// Stem Editor workspace — full DAW-style layout (sidebar mixer + scrolling
// timeline with waveforms + ruler with bars/beats). Drives the engine for
// playback and orchestrates click-track / guide-track generation from
// project metadata (BPM, time signature, markers).

// ── engine: full module, includes reorderTracks now ─────────────
import * as engine from './engine.js';
import { registerPlayingProbe } from '../state/performing.js';
import { estimateDecodedBytes, decodedBytesOfSeconds, memoryRisk } from './memoryEstimate.js';
registerPlayingProbe(() => engine.isCurrentlyPlaying());
// Click y guía por las salidas 3-4 cuando se activa en Ajustes → Audio.
window.addEventListener('livepads:audio-routing', (e) => { try { engine.setGuideToAltOutput(!!(e.detail && e.detail.alt)); } catch (_) {} });
try { if (localStorage.getItem('livepads-click-alt') === '1' || localStorage.getItem('livepads-split-lr') === '1') engine.setGuideToAltOutput(localStorage.getItem('livepads-click-alt') === '1'); } catch (_) {}
import * as projectStore from './projectStore.js';
import { exportMix } from './exporter.js';
import { captureScene, sceneMarkerAt, sceneChanges, sceneSummary, buildTemplate, applyTemplate } from './mixScenesCore.js';
import { openSaveTemplate, openTemplatePicker, storeTemplate, defaultTemplate } from './mixTemplates.js';
import { parseRpp, rppStemTracks, writeRpp } from './rppCore.js';
import { tempoSegments, beatGrid, nearestBeat, hasTempoChanges } from './tempoChangesCore.js';
import { computePeaks, drawWaveform } from './waveform.js';
import { generateClickTrack, audioBufferToWav, getClickSounds } from './clickGenerator.js';
import { isVariableTempo, clickTimes } from './tempoMapCore.js';
import { audioBufferToMp3 } from '../audio/mp3Buffer.js';
import { createZip } from '../utils/zip.js';
import { buildGuideTrack } from './guideBuilder.js';
import { SECTION_CUES, findCueById } from './sectionCatalog.js';
import { pushHistory, undo as historyUndo, redo as historyRedo, clearHistory, onHistoryChange, undoLabels, redoLabels } from './history.js';
import { detectTempoMeter, detectBeatAlignment } from './bpmDetector.js';
import { analyzeBeats } from '../analysis/beatGrid.js';
import { detectSections } from './sectionDetector.js';
import { maybeStartTour, startTour } from './tour.js';
import { addMapping, getMapping, clearMappingForTarget } from '../midi/midiMap.js';
import { setStemsMidiHandler } from '../midi/midiBindings.js';
import { mountPianoPanel, togglePiano, closePiano, isPianoOpen, pianoPanic, setInstrumentUI } from './pianoPanel.js';
import { renderEventsToBuffer, getInstrument, instrumentName as instLabel } from './pianoSampler.js';
import { openPianoRoll } from './pianoRoll.js';
import { getIsMidiLearnMode, getMidiLearnTarget, setMidiLearnTarget, getSongs } from '../state/store.js';
import { confirmDialogAsync, showDialog } from '../ui/dialog.js';
import { openLyricsFullscreen } from '../ui/lyricsFullscreen.js';
import { pushModal } from '../ui/modalStack.js';
import { openCardMoreMenu, openContextMenu } from '../ui/cardMoreMenu.js';
import { audioMenuItems } from '../ui/songMenu.js';
import { songEditFormHTML, applyLibrarySelection } from '../ui/songEditForm.js';
import { openNewSongModal } from '../ui/newSongModal.js';
import { showToast } from '../ui/toast.js';
import { esc } from '../utils/dom.js';
import { searchBoxHtml, bindSearchBox } from '../ui/searchBox.js';
import { parseQuery, matchSong } from '../utils/songQuery.js';
import { read as storageRead, write as storageWrite, remove as storageRemove } from '../utils/storage.js';

// Toast helper local — el módulo emite muchísimos avisos al usuario; antes
// usaba alert() nativo que bloquea la UI y rompe la estética. Pasa todo
// por el toast global; kind por defecto 'error' porque la mayoría son
// "algo no se pudo hacer".
const toast = (msg, kind = 'error') => window.showToast?.(msg, kind);

// ── Constants ──────────────────────────────────────────────────────
let PX_PER_SEC        = 40;     // horizontal scale of the timeline (zoomable)
const PX_PER_SEC_MIN  = 10;
const PX_PER_SEC_MAX  = 200;
let ROW_HEIGHT        = 64;     // px per track row (strip + lane same height; user-adjustable)
const ROW_HEIGHT_MIN  = 48;
const ROW_HEIGHT_MAX  = 160;
const RULER_HEIGHT    = 40;
const STRIP_WIDTH     = 220;    // sticky-left mixer strip width
const MIN_TIMELINE_PX = 2000;   // empty-project canvas width
const SAVE_DEBOUNCE_MS = 800;

const SVG_PLAY = `<svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20"><polygon points="5,3 19,12 5,21"/></svg>`;
const SVG_PAUSE = `<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`;
const SVG_STOP = `<svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20"><rect x="5" y="5" width="14" height="14" rx="1.5"/></svg>`;
const SVG_PLUS = `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" fill="none" width="14" height="14"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
// Full trash-can icon: top rail + handle on the lid + body + two vertical
// drain lines. Reads as "papelera" at small sizes — the lid-less variant
// looked like a half-formed pail.
const SVG_TRASH = `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`;
const SVG_FLAG = `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>`;

// Rotation palette: every newly-imported stem gets a different colour
// from this list. The user can still override per-track via the color
// picker; this just stops every stem from defaulting to the theme accent.
const STEM_PALETTE = [
  '#FBAE00', // theme gold
  '#a855f7', // purple
  '#06b6d4', // cyan
  '#f97316', // orange
  '#ec4899', // pink
  '#84cc16', // lime
  '#f43f5e', // rose
  '#3b82f6'  // blue
];
let nextStemColorIdx = 0;
// ── Barra de Stems siempre en 2 filas ─────────────────────────────────────
// Ninguna fila se parte en dos: si lo de una fila no cabe (p. ej. con los dos
// paneles laterales abiertos), sus piezas menos usadas pasan, en este orden, al
// menú «⋯» del final de la fila. Se mueven los MISMOS elementos (conservan IDs,
// eventos, atajos y mapeo MIDI) y vuelven a su sitio en cuanto hay espacio.
const SB_OVERFLOW = [
  { row: '.sb-row--main', before: null,
    order: ['.sb-chip--pitch', '.sb-zone--song > .sb-chip:nth-child(3)', '.sb-zone--song > .sb-chip:nth-child(2)', '.stems-histctl', '.sb-chip--bpm'] },
  { row: '.sb-row--tools', before: '.sb-group--view',
    order: ['.sb-group.sb-adv:not(.stems-loop-group)', '.stems-loop-group', '.sb-row--tools > .sb-group:first-child'] },
];
const _sbMoved = new Map();   // elemento movido → comentario que marca su sitio
function sbOverflowFor(deck, cfg) {
  const row = deck.querySelector(cfg.row);
  if (!row) return null;
  let wrap = row.querySelector(':scope > .sb-overflow');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.className = 'sb-overflow';
    wrap.innerHTML = '<button class="sb-icon sb-overflow-btn" type="button" aria-haspopup="true" aria-expanded="false" title="Más controles (no caben en la barra)" aria-label="Más controles">' +
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>' +
      '<div class="sb-overflow-pop" role="group" aria-label="Más controles" hidden></div>';
    const before = cfg.before ? row.querySelector(':scope > ' + cfg.before) : null;
    row.insertBefore(wrap, before);
    const btn = wrap.firstElementChild, pop = wrap.lastElementChild;
    const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!pop.hidden) { close(); return; }
      pop.hidden = false; btn.setAttribute('aria-expanded', 'true');
      const r = btn.getBoundingClientRect(), pw = pop.offsetWidth;
      pop.style.top = (r.bottom + 6) + 'px';
      pop.style.left = Math.max(8, Math.min(r.right - pw, window.innerWidth - pw - 8)) + 'px';
    });
    document.addEventListener('pointerdown', (e) => { if (!pop.hidden && !wrap.contains(e.target) && !e.target.closest?.('.stems-generators-pop, .stems-proj-dropdown')) close(); }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) close(); });
  }
  return { row, wrap, pop: wrap.lastElementChild };
}
let _sbPieceRO = null, _sbFitTimer = 0;
// Mientras un panel se despliega el ancho cambia en cada fotograma: se espera a
// que se asiente y se reajusta una sola vez (reajustar en cada fotograma
// entorpecía la animación).
function scheduleFitStemsBar(deck) {
  clearTimeout(_sbFitTimer);
  _sbFitTimer = setTimeout(() => fitStemsBar(deck), 90);
}
function fitStemsBar(deck) {
  if (!deck || !deck.offsetParent) return;     // oculta (otra pantalla): se ajusta al volver
  // Si una pieza cambia de ancho (aparece «Aplicar», otra sección…), reajustar.
  if (!_sbPieceRO && 'ResizeObserver' in window) {
    _sbPieceRO = new ResizeObserver(() => scheduleFitStemsBar(deck));
    deck.querySelectorAll('.sb-row--main > .sb-zone, .sb-zone--song > .sb-chip, .sb-row--tools > .sb-group').forEach((el) => _sbPieceRO.observe(el));
  }
  for (const cfg of SB_OVERFLOW) {
    const o = sbOverflowFor(deck, cfg);
    if (!o) continue;
    // Todo a su sitio y medir de nuevo.
    for (const el of [...o.pop.children]) { const mark = _sbMoved.get(el); if (mark) { mark.replaceWith(el); _sbMoved.delete(el); } }
    o.wrap.classList.remove('is-on');
    const fits = () => o.row.scrollWidth <= o.row.clientWidth + 1;
    if (fits()) { o.pop.hidden = true; continue; }
    o.wrap.classList.add('is-on');
    for (const sel of cfg.order) {
      const el = o.row.querySelector(sel);
      if (!el || el.closest('.sb-overflow') || el.offsetParent === null) continue;
      const mark = document.createComment('sb-overflow');
      el.before(mark); _sbMoved.set(el, mark);
      o.pop.appendChild(el);
      if (fits()) break;
    }
  }
}

function nextStemColor() {
  const c = STEM_PALETTE[nextStemColorIdx % STEM_PALETTE.length];
  nextStemColorIdx++;
  return c;
}

import { detectStemRole, STEM_ROLE_COLORS, STEM_KIND_BADGE } from './stemRole.js';
import { getSongStems, hasSongStems, attachStem, persistSong, songSlug, openSongStemsDialog } from './songStems.js';
import { mountLibraryPanel, LOOP_DRAG_TYPE, instrumentLabel } from './libraryPanel.js';
import { fitLoop, barsToSamples } from './loopFit.js';
import { planMerge, mergeChannel } from './loopMerge.js';
import { SECTION_TYPES, sectionStarts } from './loopStructure.js';
import { renderLoop } from './loopRender.js';
import { ensureLoopLocal, trackLoopEvent, listPacks as listLibraryPacks, getLoadSource, streamLoopAudio } from '../cloud/stemLibrary.js';
import { openQuickStart } from './quickStart.js';
import { startTake, listInputs, playClicks, calibrateLatency, getCalibratedLatency, setCalibratedLatency } from './takeRecorder.js';
import { hasFeature, requireFeature } from '../billing/license.js';

// Plan Gratis: el editor se abre para armar secuencias con los loops GRATIS de
// la Biblioteca. Meter audio propio (importar, cargar de la librería, separar)
// o sacarlo (exportar, asignar, guardar pistas) es Pro.
function proOnly(what) {
  return requireFeature('stems', `${what} es parte de LivePads Pro. Con el plan Gratis puedes armar secuencias con los loops gratis de la Biblioteca.`);
}

// ── Module state ───────────────────────────────────────────────────
let mounted = false;
// Cola de archivos que pidió importar otro módulo (ej. giList al
// "Extraer del original") antes de que el workspace estuviera montado.
// Se procesa al final de mount(). Si ya está montado, importa directo.
const pendingImportFiles = [];

export async function acceptIncomingFile(file) {
  if (!file) return;
  if (mounted) {
    await importFiles([file]);
  } else {
    pendingImportFiles.push(file);
  }
}
let nextTrackId = 1;
let projectName = 'Mi proyecto';
let bpm = 120;            // integer shown in the UI / track names
let bpmFloat = 120;       // precise tempo used for click, alignment + grid so
                          // nothing drifts across a long track
let beatsPerBar = 4;
let beatValue = 4;
let clickMultiplier = 1;  // 1x o 2x — 2x dobla el tiempo del click (corcheas)
let clickSubdivision = 1; // notas por tiempo (1 = sin subdivisión, 2 = corcheas, 3 = tresillos…)
// Tonalidad ORIGINAL del audio cargado (ej. "C", "Am", "F#m"). El selector
// del topbar muestra la tonalidad EFECTIVA = projectKey transpuesta por
// currentStemsPitch — si el usuario baja 1 semitono al transpose, ve la
// tonalidad efectiva en pantalla (C# en vez de D). Las armonías diatónicas
// se calculan contra el modo (mayor/menor), que no cambia con el shift,
// así que el cálculo es robusto en ambos sentidos.
let projectKey = null;

// Pitch-class (semitone) de cada nota. Solo sostenidos en la UI; al
// transponer hacia arriba/abajo usamos el equivalente enarmónico con #.
const PITCH_CLASSES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
// Mapa de aliases enarmónicos para aceptar entradas con bemoles si en el
// futuro habilitamos esas opciones (hoy el select solo tiene sostenidos).
const FLAT_TO_SHARP = { 'Db': 'C#', 'Eb': 'D#', 'Gb': 'F#', 'Ab': 'G#', 'Bb': 'A#' };

function keyToParts(key) {
  if (!key) return null;
  const isMinor = /m$/.test(key);
  let root = isMinor ? key.slice(0, -1) : key;
  if (FLAT_TO_SHARP[root]) root = FLAT_TO_SHARP[root];
  const idx = PITCH_CLASSES.indexOf(root);
  return idx >= 0 ? { semi: idx, minor: isMinor } : null;
}
function partsToKey(semi, isMinor) {
  const r = ((semi % 12) + 12) % 12;
  return PITCH_CLASSES[r] + (isMinor ? 'm' : '');
}
function transposeKey(key, semitones) {
  const p = keyToParts(key);
  if (!p) return null;
  return partsToKey(p.semi + semitones, p.minor);
}

// La tonalidad efectiva es lo que el audio realmente está sonando AHORA:
// la original transpuesta por el shift master actual.
function getEffectiveKey() {
  if (!projectKey) return null;
  return transposeKey(projectKey, currentStemsPitch);
}

// Tonalidad en un momento específico del audio. Busca el marker más
// reciente (con tonalidad seteada) cuyo atSec sea ≤ sec. Si ninguno
// tiene tonalidad, cae al projectKey global. Devuelve EFECTIVA (con el
// shift master aplicado), igual que getEffectiveKey.
//
// Caso típico: canción en Em que modula a G en el último coro. El
// usuario pone un marker "Coro final" en el cambio, le asigna G, y al
// generar armonía DESPUÉS de ese tiempo el menú armónico usa G en vez
// de Em. Antes de ese marker sigue usando Em (o projectKey).
function getKeyAtTime(sec) {
  let base = projectKey;
  // Markers ordenados por atSec ascendente; tomamos el ÚLTIMO con key
  // que sea <= sec.
  const sorted = markers.slice().sort((a, b) => a.atSec - b.atSec);
  for (const m of sorted) {
    if (m.atSec > sec) break;
    if (m.key) base = m.key;
  }
  if (!base) return null;
  return transposeKey(base, currentStemsPitch);
}

// Actualiza el select para mostrar la tonalidad efectiva sin disparar
// el onchange (que reinterpretaría el valor como original).
function paintEffectiveKeyUI() {
  const sel = document.getElementById('stems-key');
  if (!sel) return;
  const eff = getEffectiveKey();
  sel.value = eff || '';
}
// Which beats of the bar get the accent click. Length tracks beatsPerBar;
// default accents beat 1 only. User-configurable via the accent chips.
let accentPattern = [true, false, false, false];
function makeDefaultAccent(n) { const a = new Array(n).fill(false); a[0] = true; return a; }
let markers = [];        // array of { id, label, atSec, url }
let nextMarkerId = 1;
const trackRows = new Map();   // trackId → { strip, lane, canvas }
const peaksCache = new Map();  // trackId → Float32Array peaks
// Pistas MIDI (piano): notas editables por pista. La pista mantiene además un
// audio auto-renderizado (freeze) en el engine para sonar/mezclar/exportar.
const trackNotes = new Map();  // trackId → [{ midi, velocity, startSec, durationSec }]
const trackInstrument = new Map(); // trackId → instrumento (piano/rhodes/pad/lead/bass)
// trackId → instrumento del loop de la Biblioteca (drums, bass, pad…). Marca las
// pistas "de loops" para que los loops nuevos del mismo instrumento se sumen a
// ellas en vez de crear una pista por loop.
const trackLoopInstrument = new Map();
// Carpetas: grupo propio de cada pista (id → { key, label }) y carpetas plegadas.
const trackGroup = new Map();
let foldedGroups = new Set();
let activeRecId = null;        // pista MIDI que se está grabando ahora mismo

let saveTimer = null;
let saveDeferred = false; // hay un guardado pendiente que se pospuso por estar reproduciendo
// Proyecto con nombre («Guardar como…» / «Abrir») del que el proyecto en curso es
// copia de trabajo: { slug, name } o null. Sirve para ofrecer guardar los cambios
// en él antes de abrir otro (antes se perdían sin aviso).
let linkedProject = null;
let pillTimer = null;

function formatTime(sec) {
  if (!isFinite(sec)) return '0:00';
  const s = Math.max(0, sec);
  const mm = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  return `${mm}:${String(ss).padStart(2, '0')}`;
}
function formatTimecode(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const mm = Math.floor(sec / 60);
  const ss = Math.floor(sec % 60);
  const ms = Math.floor((sec - Math.floor(sec)) * 1000);
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

// Public toggle used by the global keydown router (app.js) so Space in
// the Stems workspace controls stems playback instead of the Pads master.
// Behaviour: if playing → pause (keep position); if paused/stopped → play.
export function toggleStemsPlay() {
  if (!mounted) return;
  if (engine.isCurrentlyPlaying()) engine.pause();
  else { resumeAutoFollow(); engine.play(); }
}

// Public: corte de audio para el pánico global (Esc). app.js lo llama sobre el
// módulo de Stems si está montado, para que un Esc detenga TAMBIÉN la
// reproducción del timeline, no solo los pads/secuencia.
export function stemsPanicStop() {
  // Con la importación en segundo plano, un Esc en Pads/Aprender (pánico) no la corta.
  try { if (inStems()) cancelImport(); } catch (_) {}
  try { if (engine.isCurrentlyPlaying()) engine.stop(); } catch (_) {}
  try { pianoPanic(); } catch (_) {}
}

// Public: drop a marker at the current playhead using whatever section is
// selected in the dropdown. Bound to the `M` key from the global handler.
export function addStemsMarker() {
  if (!mounted) return;
  onAddMarker();
}

// Public hooks for the global keymap to invoke undo/redo from app.js.
export function stemsUndo() { if (mounted) { flushNudge(); historyUndo(); } }

// Botones Deshacer / Rehacer + lista de pasos (clic en un paso = volver hasta ahí).
function bindHistoryUi(root) {
  const undoBtn = root.querySelector('#stems-undo'), redoBtn = root.querySelector('#stems-redo');
  const histBtn = root.querySelector('#stems-hist'), pop = root.querySelector('#stems-hist-pop');
  if (!undoBtn || !redoBtn || !histBtn || !pop) return;
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const closePop = () => { pop.classList.add('hidden'); histBtn.setAttribute('aria-expanded', 'false'); };
  const paintPop = () => {
    const un = undoLabels(), re = redoLabels();
    pop.innerHTML =
      (re.length ? `<div class="stems-hist-k">Rehacer</div>` + re.slice().reverse().map((l, i) =>
        `<button type="button" class="stems-hist-item is-redo" data-redo="${re.length - i}" role="menuitem">${esc(l)}</button>`).join('') : '')
      + `<div class="stems-hist-now">Estado actual</div>`
      + (un.length ? un.slice(0, 40).map((l, i) =>
        `<button type="button" class="stems-hist-item" data-undo="${i + 1}" role="menuitem" title="Deshacer hasta aquí (${i + 1} ${i ? 'pasos' : 'paso'})">${esc(l)}</button>`).join('')
        : '<div class="stems-hist-empty">Aún no hay cambios que deshacer.</div>');
  };
  const sync = () => {
    const un = undoLabels(), re = redoLabels();
    undoBtn.disabled = !un.length;
    redoBtn.disabled = !re.length;
    histBtn.disabled = !un.length && !re.length;
    undoBtn.title = un.length ? `Deshacer: ${un[0]} (Ctrl+Z)` : 'Deshacer (Ctrl+Z)';
    redoBtn.title = re.length ? `Rehacer: ${re[0]} (Ctrl+Y)` : 'Rehacer (Ctrl+Y)';
    if (!pop.classList.contains('hidden')) { if (histBtn.disabled) closePop(); else paintPop(); }
  };
  onHistoryChange(sync);
  undoBtn.addEventListener('click', () => stemsUndo());
  redoBtn.addEventListener('click', () => stemsRedo());
  histBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (pop.classList.contains('hidden')) { paintPop(); pop.classList.remove('hidden'); histBtn.setAttribute('aria-expanded', 'true'); }
    else closePop();
  });
  pop.addEventListener('click', (e) => {
    const it = e.target.closest('.stems-hist-item');
    if (!it) return;
    const nu = Number(it.dataset.undo) || 0, nr = Number(it.dataset.redo) || 0;
    for (let i = 0; i < nu; i++) stemsUndo();
    for (let i = 0; i < nr; i++) stemsRedo();
    closePop();
  });
  document.addEventListener('mousedown', (e) => {
    if (!pop.classList.contains('hidden') && !pop.contains(e.target) && !histBtn.contains(e.target)) closePop();
  });
  sync();
}
export function stemsRedo() { if (mounted) historyRedo(); }

// Public entry point to trigger the tour manually (from menu / cheat-sheet).
export function showStemsTour() { startTour(); }

// ── Stems MIDI (independent map; only active while the Stems workspace is
//    the current scope — see midiBindings/midiMap). Mappings here NEVER touch
//    the Pads map. Wired once from mount(). ───────────────────────────────
let stemsMidiWired = false;
function wireStemsMidi() {
  if (stemsMidiWired) return;
  stemsMidiWired = true;
  setStemsMidiHandler(handleStemsMidi);
  // Learn-target capture for Stems controls (the Pads intercept ignores us).
  document.addEventListener('click', stemsLearnClick, true);
}

const stripsList = () => [...document.querySelectorAll('#stems-console-strips .stems-console-strip')];
const stripBySlot = (slot) => stripsList()[Number(slot)] || null;

function stemsLearnClick(e) {
  if (!getIsMidiLearnMode()) return;
  if (document.body.dataset.workspace !== 'stems') return;
  if (e.target.closest('#midi-learn-overlay')) return; // exit handled elsewhere

  let target = null;
  if (e.target.closest('#stems-play')) target = { action: 'st_play' };
  else if (e.target.closest('#stems-stop')) target = { action: 'st_stop' };
  else if (e.target.closest('#stems-master-vol')) target = { action: 'st_master_vol' };
  else if (e.target.closest('#stems-add-marker')) target = { action: 'st_marker' };
  else if (e.target.closest('#stems-add-click')) target = { action: 'st_genclick' };
  else if (e.target.closest('#stems-detect-sections')) target = { action: 'st_detectsec' };
  else if (e.target.closest('#stems-bpm-detect')) target = { action: 'st_detectbpm' };
  else if (e.target.closest('#stems-rebuild-guide')) target = { action: 'st_guide' };
  else {
    const strip = e.target.closest('.stems-console-strip');
    const ctrl  = e.target.closest('[data-action]');
    const ACT = { vol: 'st_vol', pan: 'st_pan', mute: 'st_mute', solo: 'st_solo' };
    if (strip && ctrl && ACT[ctrl.dataset.action]) {
      const slot = stripsList().indexOf(strip);
      if (slot >= 0) target = { action: ACT[ctrl.dataset.action], id: slot };
    }
  }
  if (!target) return;
  e.stopPropagation(); e.preventDefault();
  setMidiLearnTarget(target);
  const ov = document.getElementById('midi-learn-overlay');
  if (ov) ov.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="15" height="15" style="vertical-align:-2px;margin-right:6px"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v9M15 4v9M7.5 4v6M12 4v6M16.5 4v6"/></svg><b>Stems</b> — esperando MIDI para: <b>${target.action}${target.id != null ? ' ' + (target.id + 1) : ''}</b>… Toca tu controlador.`;
}

function handleStemsMidi(cmd, data1, data2) {
  const isCC = cmd >= 176 && cmd <= 191;
  const mapKey = isCC ? `cc_${data1}` : `note_${data1}`;

  // Learn mode → capture (strict uniqueness within the Stems scope).
  if (getIsMidiLearnMode() && getMidiLearnTarget()) {
    if (data2 > 0) {
      const target = getMidiLearnTarget();
      clearMappingForTarget(target, false);
      addMapping(mapKey, target);
      const ov = document.getElementById('midi-learn-overlay');
      if (ov) ov.innerHTML = `✅ ¡Asignado y guardado! (Stems) Selecciona otro o sal.`;
      setMidiLearnTarget(null);
    }
    return;
  }

  const m = getMapping(mapKey, data1);
  if (!m) return;

  // Continuous controls (use the 0-127 value).
  if (m.action === 'st_master_vol') {
    const el = document.getElementById('stems-master-vol');
    if (el) { el.value = Math.round((data2 / 127) * 100); el.dispatchEvent(new Event('input', { bubbles: true })); }
    return;
  }
  if (m.action === 'st_vol') {
    const strip = stripBySlot(m.id); if (!strip) return;
    const id = strip.dataset.trackId;
    const pct = Math.round((data2 / 127) * 100);
    engine.setTrackVolume(id, pct / 100);
    syncConsoleStripVol(id, pct);
    scheduleSave();
    return;
  }
  if (m.action === 'st_pan') {
    const strip = stripBySlot(m.id); if (!strip) return;
    const panInput = strip.querySelector('[data-action="pan"]');
    if (panInput) { panInput.value = Math.round((data2 / 127) * 200 - 100); panInput.dispatchEvent(new Event('input', { bubbles: true })); }
    return;
  }

  // Triggers (act on press only).
  if (data2 <= 0) return;
  switch (m.action) {
    case 'st_play':       toggleStemsPlay(); break;
    case 'st_stop':       engine.stop(); break;
    case 'st_marker':     addStemsMarker(); break;
    case 'st_genclick':   onAddClickTrack(); break;
    case 'st_detectsec':  onDetectSections(); break;
    case 'st_detectbpm':  onDetectBpm(); break;
    case 'st_guide':      onRebuildGuide(); break;
    case 'st_mute':       stripBySlot(m.id)?.querySelector('[data-action="mute"]')?.click(); break;
    case 'st_solo':       stripBySlot(m.id)?.querySelector('[data-action="solo"]')?.click(); break;
  }
}

export async function mount() {
  if (mounted) return;
  mounted = true;

  engine.init({
    onPlayingChange: applyPlayingState,
    onTimeUpdate: applyTimeUpdate,
    onLoop: onEngineLoop,
  });

  wireStemsMidi();

  const root = document.getElementById('workspace-stems');
  if (!root) return;
  root.innerHTML = SHELL_HTML;
  wireTopbarEvents(root);
  wireQuickMix();
  wireArrangeEvents(root);
  wireSeekClicks(root);
  wireFollowPause();
  wireRangeSelect(root);
  wireRowReorder(root);
  wireConsoleReorder(root);
  wireTrackSelection(root);
  wireConsoleCollapse(root);
  wireConsoleResize(root);
  wirePiano(root);
  wireLibrary(root);
  refreshSectionDropdown();
  refreshClickSoundDropdown();
  renderAccentChips();
  refreshTimelineWidth();
  bindSetlistPanel();

  // Repaint waveforms whenever the global theme changes so the accent
  // colour stays in sync with whatever the user picked in Ajustes.
  document.addEventListener('livepads:theme-change', () => redrawAllWaveforms());

  // Master VU meter — animate while the engine is playing. Cheap RAF
  // loop that reads peak from the analyser; idle when stopped so we
  // don't burn frames on silence.
  startMasterMeter();

  // Ocultamos el estado "Sin pistas aún" hasta saber si hay proyecto guardado:
  // así no parpadea mientras se lee/restaura. Solo se muestra si no hay nada.
  const emptyEl = document.getElementById('stems-empty');
  if (emptyEl) emptyEl.hidden = true;
  try {
    const restored = await projectStore.loadCurrent();
    if (restored && (restored.tracks?.length || restored.markers?.length)) {
      await rehydrate(restored);
    } else if (emptyEl) {
      emptyEl.hidden = false;
    }
  } catch (e) {
    console.warn('Could not restore stem project:', e);
    hideRestoreOverlay();
    if (emptyEl) emptyEl.hidden = false;
  }

  // Procesa archivos que pidieron importar antes de que el workspace
  // estuviera listo (ej. giList → "Extraer del original"). El usuario
  // ya pidió la acción; el archivo aterriza solo, sin pasos extra.
  if (pendingImportFiles.length) {
    const files = pendingImportFiles.splice(0);
    await importFiles(files);
  }
}

// ── HTML shell ─────────────────────────────────────────────────────
const SHELL_HTML = `
  <div class="stems-shell">

   <!-- Panel de canciones (setlist) — contexto del servicio mientras mezclás +
        destino de la asignación. Clic en una canción → renderiza y asigna la
        mezcla a su slot (Secuencia/Original según el toggle). Colapsable. -->
   <aside class="stems-setlist" id="stems-setlist">
     <!-- Riel visible SOLO cuando el panel está colapsado: indica que ahí están
          las canciones. Clic en el riel también expande (además del chevron). -->
     <div class="ssl-rail" aria-hidden="true" title="Mostrar canciones">
       <span class="ssl-rail-top">
         <span class="ssl-title-icon" aria-hidden="true">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
         </span>
         <span class="ssl-rail-text">Canciones</span>
         <span class="ssl-rail-chevron" aria-hidden="true">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="15" height="15"><polyline points="9 6 15 12 9 18"/></svg>
         </span>
       </span>
       <span class="ssl-rail-count" id="stems-setlist-count" title="Canciones en la librería"></span>
     </div>
     <!-- Encabezado (visible expandido): icono + título + botón de contraer. -->
     <div class="ssl-title-row">
       <span class="ssl-title-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></span>
       <span class="ssl-title-label">Canciones</span>
       <button class="ssl-collapse-btn" id="stems-setlist-collapse" type="button" title="Contraer panel" aria-label="Contraer panel">
         <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="16" height="16"><polyline points="15 18 9 12 15 6"/></svg>
       </button>
     </div>
     <div class="ssl-head">
       <button class="ssl-add" id="stems-setlist-add" title="Agregar una canción nueva a la librería" aria-label="Agregar canción"><svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3.1" fill="none" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>
       <div class="ssl-slot" role="group" aria-label="Filtro de canciones">
         <button class="ssl-slot-btn active" data-slot="all" title="Ver todas las canciones">Todas</button>
         <button class="ssl-slot-btn" data-slot="sequence" title="Ver solo las canciones que tienen Secuencia">Secuencia</button>
         <button class="ssl-slot-btn" data-slot="original" title="Ver solo las canciones que tienen Original">Original</button>
       </div>
     </div>
     <div class="ssl-searchbox">${searchBoxHtml({
       placeholder: 'Canción, artista o una frase de la letra…',
       label: 'Buscar canción',
       inputClass: 'ssl-search',
       chips: [
         ['tiene:secuencia', 'Con secuencia'], ['tiene:original', 'Con original'],
         ['tiene:letra', 'Con letra'], ['sin:letra', 'Sin letra'],
         ['modo:mayor', 'Mayor'], ['modo:menor', 'Menor'],
       ],
       extra: `<button class="ssl-libfilter" id="stems-setlist-libfilter" type="button" hidden title="Ver solo las canciones que tienen sus pistas por separado en la Biblioteca" aria-label="Solo canciones con pistas en la Biblioteca">
        <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" fill="none" width="14" height="14"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
      </button>`,
     })}</div>
     <div class="ssl-list" id="stems-setlist-list"></div>
     <div class="ssl-hint">Clic → carga y reproduce en el timeline · Clic derecho → asignar audio.</div>
   </aside>

   <div class="stems-main">

   <div class="stems-deck sb">
    <!-- ═══ Barra de Stems en 2 filas por tarea ═══════════════════════════
         Fila 1: Proyecto · Transporte · Datos de la canción.
         Fila 2: herramientas de edición (Marcadores · Ensayo · Click · Vista).
         Todos los IDs se conservan (handlers, mapeo MIDI y tour). -->
    <header class="sb-row sb-row--main">
      <div class="sb-zone sb-zone--project">
        <button class="stems-btn stems-btn--primary" id="stems-import" title="Importar archivos de audio como pistas">${SVG_PLUS} Importar</button>
        <button class="stems-btn stems-btn--ghost" id="stems-library-toggle" title="Biblioteca: loops listos para tu secuencia (se ajustan solos al BPM y al tono del proyecto)">
          <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" fill="none" width="14" height="14"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
          Biblioteca
        </button>
        <input type="file" id="stems-file-input" accept="audio/*" multiple hidden>
        <div class="sb-project">
          <input class="stems-project-name" id="stems-project-name" value="Mi proyecto" spellcheck="false" title="Nombre del proyecto (clic para cambiarlo)">
          <div class="stems-proj-menu">
            <button class="sb-icon" id="stems-proj-toggle" title="Proyecto: nuevo, abrir, guardar como…" aria-label="Menú del proyecto">
              <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" fill="none" width="12" height="12"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
            <div class="stems-proj-dropdown" id="stems-proj-dropdown" hidden>
              <button data-proj-cmd="new"     class="stems-proj-item">Nuevo (vaciar actual)</button>
              <button data-proj-cmd="save-as" class="stems-proj-item">Guardar como…</button>
              <button data-proj-cmd="open"    class="stems-proj-item">Abrir proyecto…</button>
              <button data-proj-cmd="export-tracks" class="stems-proj-item">Exportar cada pista (.zip)</button>
              <div class="stems-proj-sep" role="separator"></div>
              <button data-proj-cmd="mtlib" class="stems-proj-item">Mis carpetas de multitracks…</button>
              <button data-proj-cmd="rpp" class="stems-proj-item">Importar sesión de REAPER (.rpp)…</button>
              <button data-proj-cmd="rpp-export" class="stems-proj-item">Exportar a REAPER (.rpp)…</button>
              <div class="stems-proj-sep" role="separator"></div>
              <button data-proj-cmd="tpl-save" class="stems-proj-item">Guardar mezcla como plantilla…</button>
              <button data-proj-cmd="tpl-apply" class="stems-proj-item">Aplicar plantilla de mezcla…</button>
            </div>
          </div>
        </div>
        <div class="stems-generators-wrap">
          <button class="stems-btn stems-btn--ghost" id="stems-export-trigger" type="button" disabled title="Exportar la mezcla o asignarla a una canción" aria-haspopup="menu" aria-expanded="false">
            <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" fill="none" width="14" height="14"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Exportar
            <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" fill="none" width="10" height="10" style="opacity:.7"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <div class="stems-generators-pop hidden" id="stems-export-pop" role="menu">
            <button class="stems-btn stems-btn--subtle" id="stems-assign" disabled role="menuitem" title="Renderiza la mezcla y la asigna directo a una canción (Secuencia u Original), copiándola a la librería de OneDrive">
              <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" fill="none" width="14" height="14"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
              Asignar a canción
            </button>
            <button class="stems-btn stems-btn--subtle" id="stems-export" disabled role="menuitem" title="Exporta la mezcla completa a un archivo MP3">
              <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" fill="none" width="14" height="14"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Exportar MP3
            </button>
            <button class="stems-btn stems-btn--subtle" id="stems-export-split" disabled role="menuitem" title="Para in-ears: el click y la guía salen solo por el canal izquierdo y la banda solo por el derecho, en un MP3. Con un cable en Y cada lado va a su sitio.">
              <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><path d="M12 3v18"/><path d="M8 8H4v8h4"/><path d="M16 8h4v8h-4"/></svg>
              Exportar click a la izquierda
            </button>
            <button class="stems-btn stems-btn--subtle" id="stems-save-song-stems" disabled role="menuitem" title="Guarda CADA pista del timeline como pista separada de una canción. Después cualquiera puede cargar solo las que quiera para practicar (por ejemplo, todo menos su instrumento).">
              <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" fill="none" width="14" height="14"><rect x="3" y="4" width="18" height="4" rx="1"/><rect x="3" y="10" width="18" height="4" rx="1"/><rect x="3" y="16" width="18" height="4" rx="1"/></svg>
              Guardar pistas en canción
            </button>
          </div>
        </div>
        <div class="stems-histctl" role="group" aria-label="Deshacer y rehacer">
          <button class="sb-icon" id="stems-undo" type="button" title="Deshacer (Ctrl+Z)" aria-label="Deshacer" disabled>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 14 4 9 9 4"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>
          </button>
          <button class="sb-icon" id="stems-redo" type="button" title="Rehacer (Ctrl+Y)" aria-label="Rehacer" disabled>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 14 20 9 15 4"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>
          </button>
          <button class="sb-icon stems-hist-more" id="stems-hist" type="button" title="Historial: ver los pasos y volver a cualquiera" aria-label="Historial de cambios" aria-haspopup="menu" aria-expanded="false" disabled>
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <div class="stems-generators-pop stems-hist-pop hidden" id="stems-hist-pop" role="menu"></div>
        </div>
      </div>

      <div class="sb-zone sb-zone--transport stems-tb-mid">
        <button class="stems-tb-btn" id="stems-restart" title="Volver al inicio (sin detener)" disabled>
          <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><polygon points="19 20 9 12 19 4 19 20" fill="currentColor"></polygon><line x1="5" y1="19" x2="5" y2="5"></line></svg>
        </button>
        <button class="stems-tb-btn" id="stems-stop" title="Stop (vuelve al inicio)">${SVG_STOP}</button>
        <button class="stems-tb-btn stems-tb-btn--play" id="stems-play" title="Play / Pausa (Espacio)" disabled>${SVG_PLAY}</button>
        <span class="sb-rec">
          <button class="stems-tb-btn stems-tb-btn--rec" id="stems-rec" title="Grabarte encima: suena el proyecto y se graba tu micrófono en una pista nueva (tecla R)" aria-label="Grabarte encima" disabled>
            <span class="stems-rec-dot" aria-hidden="true"></span>
          </button>
          <button class="stems-tb-btn stems-rec-menu" id="stems-rec-menu" type="button" title="Opciones de grabación: entrada, cuenta de entrada, escucharte y calibrar latencia" aria-label="Opciones de grabación">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
        </span>
        <div class="sb-time">
          <span class="stems-tb-time" id="stems-tb-time" title="Posición / duración total">
            <span id="stems-tb-cur">0:00</span><span class="stems-tb-time-sep">/</span><span id="stems-tb-total">0:00</span>
          </span>
          <span class="stems-readout" title="Posición exacta (minutos:segundos.milisegundos)">
            <span class="value mono" id="stems-timecode">00:00.000</span>
            <span class="stems-state-pill" id="stems-state-pill">Detenido</span>
          </span>
        </div>
      </div>

      <div class="sb-zone sb-zone--song" role="group" aria-label="Datos de la canción">
        <label class="sb-chip sb-chip--bpm" title="Tempo del proyecto">
          <span class="sb-chip-k">BPM</span>
          <input type="number" id="stems-bpm" min="20" max="300" value="120" aria-label="BPM del proyecto">
          <button class="stems-bpm-detect" id="stems-bpm-detect" type="button" title="Detectar BPM y compás de la primera pista importada">
            <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="11" height="11"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
            Detectar
          </button>
        </label>
        <label class="sb-chip" title="Compás">
          <span class="sb-chip-k">Compás</span>
          <select id="stems-sig">
            <option value="2/4">2/4</option>
            <option value="3/4">3/4</option>
            <option value="4/4" selected>4/4</option>
            <option value="5/4">5/4</option>
            <option value="6/4">6/4</option>
            <option value="6/8">6/8</option>
            <option value="7/8">7/8</option>
            <option value="9/8">9/8</option>
            <option value="12/8">12/8</option>
          </select>
        </label>
        <!-- Tonalidad EFECTIVA (incluye la transposición); habilita las armonías diatónicas. -->
        <label class="sb-chip" title="Tonalidad de la canción (habilita armonías diatónicas)">
          <span class="sb-chip-k">Tono</span>
          <select id="stems-key">
            <option value="">—</option>
            <option value="" disabled>── Mayores ──</option>
            <option value="C">C</option><option value="C#">C#</option>
            <option value="D">D</option><option value="D#">D#</option>
            <option value="E">E</option><option value="F">F</option>
            <option value="F#">F#</option><option value="G">G</option>
            <option value="G#">G#</option><option value="A">A</option>
            <option value="A#">A#</option><option value="B">B</option>
            <option value="" disabled>── Menores ──</option>
            <option value="Am">Am</option><option value="A#m">A#m</option>
            <option value="Bm">Bm</option><option value="Cm">Cm</option>
            <option value="C#m">C#m</option><option value="Dm">Dm</option>
            <option value="D#m">D#m</option><option value="Em">Em</option>
            <option value="Fm">Fm</option><option value="F#m">F#m</option>
            <option value="Gm">Gm</option><option value="G#m">G#m</option>
          </select>
        </label>
        <!-- Transponer: ±N semitonos a TODAS las pistas sin cambiar el tempo (render offline). -->
        <div class="sb-chip sb-chip--pitch" title="Transponer: fija ±N semitonos y pulsa Aplicar. Doble clic en el número para volver a 0.">
          <span class="sb-chip-k">Transp.</span>
          <div class="stems-pitch-group" id="stems-pitch-group">
            <button class="stems-pitch-btn" id="stems-pitch-down" type="button" title="Bajar 1 semitono">−</button>
            <span class="stems-pitch-val" id="stems-pitch-val" title="Semitonos (doble clic para volver a 0)">0</span>
            <button class="stems-pitch-btn" id="stems-pitch-up" type="button" title="Subir 1 semitono">+</button>
          </div>
          <button class="stems-pitch-apply" id="stems-pitch-apply" type="button" title="Aplicar la transposición a todas las pistas" hidden>Aplicar</button>
        </div>
      </div>
    </header>

    <header class="sb-row sb-row--tools">
      <!-- Marcadores: secciones de la canción -->
      <div class="sb-group" role="group" aria-label="Marcadores">
        <span class="sb-group-k">${SVG_FLAG} Secciones</span>
        <select id="stems-section-select" class="stems-mini-select" aria-label="Sección a añadir" title="Sección que se añade"></select>
        <button class="stems-btn stems-btn--accent sb-icon-txt" id="stems-add-marker" title="Añadir esa sección en la posición actual">${SVG_PLUS} Añadir</button>
        <button class="sb-icon sb-adv" id="stems-detect-sections" title="Detectar secciones: si hay pista guía, la escucha («Verse», «Coro»…); si no, analiza la canción" aria-label="Detectar secciones">
          <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" width="15" height="15"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>
        </button>
        <button class="sb-icon sb-icon--danger sb-adv" id="stems-clear-markers" title="Borrar todos los marcadores (Ctrl+Z deshace)" aria-label="Borrar todos los marcadores">${SVG_TRASH}</button>
        <!-- Directo: saltar entre secciones y repetir la actual. Son botones para poder
             asignarlos a un pedal o a un pad MIDI (Aprender MIDI → clic en el botón). -->
        <span class="sb-sep" aria-hidden="true"></span>
        <button class="sb-icon" id="stems-sec-prev" type="button" title="Sección anterior (Re Pág) · asignable a MIDI" aria-label="Ir a la sección anterior">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M7 5h2v14H7zM20 5v14l-10-7z"/></svg>
        </button>
        <button class="sb-icon" id="stems-sec-next" type="button" title="Sección siguiente (Av Pág) · asignable a MIDI" aria-label="Ir a la sección siguiente">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M15 5h2v14h-2zM4 5v14l10-7z"/></svg>
        </button>
        <button class="sb-icon" id="stems-sec-loop" type="button" aria-pressed="false" title="Repetir la sección actual hasta que lo quites (Mayús+L) · asignable a MIDI" aria-label="Repetir la sección actual">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 2 21 6 17 10"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><polyline points="7 22 3 18 7 14"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>
        </button>
      </div>

      <!-- Ensayo: repetir un tramo y bajar la velocidad -->
      <div class="sb-group stems-loop-group sb-adv" role="group" aria-label="Ensayo">
        <span class="sb-group-k">
          <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
          Ensayo
        </span>
        <button class="sb-icon stems-loop-ab" id="stems-loop-a" type="button" title="Marcar el punto A en la posición actual">A</button>
        <button class="sb-icon stems-loop-ab" id="stems-loop-b" type="button" title="Marcar el punto B en la posición actual">B</button>
        <button class="stems-btn stems-btn--subtle" id="stems-loop-toggle" title="Repetir (loop) entre A y B, o entre dos marcadores">Loop</button>
        <label class="stems-speed" title="Velocidad de reproducción. El tono NO cambia: a 0.5× las notas siguen en la misma tonalidad.">
          <select id="stems-speed" class="stems-speed-select" aria-label="Velocidad">
            <option value="0.5">0.50×</option>
            <option value="0.6">0.60×</option>
            <option value="0.7">0.70×</option>
            <option value="0.8">0.80×</option>
            <option value="0.9">0.90×</option>
            <option value="1" selected>1.00×</option>
            <option value="1.1">1.10×</option>
            <option value="1.25">1.25×</option>
          </select>
        </label>
      </div>

      <!-- Click y guía -->
      <div class="sb-group sb-adv" role="group" aria-label="Click y guía">
        <span class="sb-group-k">
          <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><path d="M9 3h6l3 18H6z"/><line x1="12" y1="15" x2="16" y2="6"/></svg>
          Click
        </span>
        <select id="stems-click-sound" class="stems-mini-select" aria-label="Sonido del click" title="Sonido del click"></select>
        <div class="stems-accent" id="stems-accent" title="Acentos: marca qué tiempos del compás suenan acentuados"></div>
        <div class="stems-click-mult" role="group" aria-label="Multiplicador del click" title="Multiplicador del click: 2x dobla el tiempo (corcheas)">
          <button class="stems-mult-btn is-on" id="stems-click-1x" data-mult="1" type="button">1x</button>
          <button class="stems-mult-btn" id="stems-click-2x" data-mult="2" type="button">2x</button>
        </div>
        <div class="stems-generators-wrap">
          <button class="stems-btn stems-btn--subtle" id="stems-generators-trigger" type="button" title="Crear la pista de Click o de Guía" aria-haspopup="menu" aria-expanded="false">
            ${SVG_PLUS} Pista
            <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" fill="none" width="10" height="10" style="opacity:.7"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <div class="stems-generators-pop hidden" id="stems-generators-pop" role="menu">
            <button class="stems-btn stems-btn--subtle" id="stems-add-click" title="Genera un click track al BPM actual">
              <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14"><circle cx="12" cy="12" r="9"/><line x1="12" y1="5" x2="12" y2="12"/><line x1="12" y1="12" x2="16" y2="14"/></svg>
              Generar Click
            </button>
            <button class="stems-btn stems-btn--subtle" id="stems-rebuild-guide" title="Regenera la pista de guía con los marcadores actuales">
              <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>
              Generar Guía
            </button>
          </div>
        </div>
      </div>

      <!-- Vista: imán, zoom y ayuda (a la derecha) -->
      <div class="sb-group sb-group--view stems-tb-right" role="group" aria-label="Vista">
        <div class="stems-snapctl">
          <button type="button" id="stems-snap-trigger" class="stems-snap-btn is-on" aria-haspopup="menu" aria-expanded="false"
            title="Imán (cuantizar): al mover, recortar o marcar, se pega a la rejilla del compás. Clic para elegir o quitarlo. Tecla N: encender/apagar.">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v8a6 6 0 0 0 12 0V3"/><line x1="6" y1="7" x2="10" y2="7"/><line x1="14" y1="7" x2="18" y2="7"/><line x1="10" y1="3" x2="10" y2="11"/><line x1="14" y1="3" x2="14" y2="11"/></svg>
            <span class="stems-snap-word">Imán:</span>
            <b id="stems-snap-label">Tiempo</b>
            <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" fill="none" width="10" height="10" style="opacity:.7"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <div class="stems-generators-pop stems-snap-pop hidden" id="stems-snap-pop" role="menu">
            <div class="stems-snap-pop-head"><b>Imán</b> — al mover, recortar o marcar, lo que arrastras se pega a la rejilla.</div>
            <button type="button" class="stems-snap-opt" data-snap="off" role="menuitemradio"><b>Libre</b><small>Sin imán: lo colocas exactamente donde lo sueltes</small></button>
            <button type="button" class="stems-snap-opt" data-snap="bar" role="menuitemradio"><b>Compás</b><small>Se pega al inicio de cada compás</small></button>
            <button type="button" class="stems-snap-opt" data-snap="1" role="menuitemradio"><b>Tiempo</b><small>A cada pulso (negra)</small></button>
            <button type="button" class="stems-snap-opt" data-snap="0.5" role="menuitemradio"><b>½ tiempo</b><small>A cada medio pulso (corchea)</small></button>
            <button type="button" class="stems-snap-opt" data-snap="0.25" role="menuitemradio"><b>¼ de tiempo</b><small>Lo más fino (semicorchea)</small></button>
            <div class="stems-snap-pop-foot">Tecla <kbd>N</kbd> enciende/apaga · <kbd>Alt</kbd> al arrastrar = libre por un momento</div>
          </div>
        </div>
        <div class="stems-zoomctl" role="group" aria-label="Zoom del timeline">
          <button class="stems-zoom-btn" id="stems-zoom-out" type="button" title="Alejar (Alt+rueda)" aria-label="Alejar">
            <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" width="14" height="14"><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
          <span class="stems-zoom-readout" id="stems-zoom-readout" title="Nivel de zoom">100%</span>
          <button class="stems-zoom-btn" id="stems-zoom-in" type="button" title="Acercar (Alt+rueda)" aria-label="Acercar">
            <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" width="14" height="14"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
          <button class="stems-zoom-btn stems-zoom-fit" id="stems-zoom-fit" type="button" title="Ajustar: ver toda la canción en la pantalla" aria-label="Ajustar toda la canción a la pantalla">
            <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
          </button>
        </div>
        <button class="sb-icon sb-tools-toggle" id="stems-tools-toggle" type="button" aria-pressed="false" aria-label="Mostrar u ocultar herramientas" title="Barra simple o completa: oculta o muestra las herramientas de ensayo y de click (loop A-B, velocidad, sonido del click, acentos)"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="14" y2="12"/><line x1="4" y1="17" x2="9" y2="17"/></svg></button>
        <button class="sb-icon stems-help-btn" id="stems-help" title="Atajos del timeline (?) — zoom: Alt+rueda · altura de pistas: Ctrl+rueda" aria-label="Atajos de teclado">?</button>
      </div>
    </header>
   </div>


    <main class="stems-arrange" id="stems-arrange">
      <div class="stems-arrange-inner" id="stems-arrange-inner">
        <div class="stems-loop-overlay" id="stems-loop-overlay" hidden></div>
        <!-- Líneas verticales de los marcadores: viven aquí (z-index 1, como el
             overlay de rango) en vez de colgar del header, así el strip izquierdo
             (z-index 2) las tapa y NO se solapan con la pista a la izquierda. -->
        <div class="stems-marker-lines" id="stems-marker-lines"></div>
        <header class="stems-head-row">
          <div class="stems-head-spacer">
            <span class="stems-head-spacer-label">Pistas</span>
          </div>
          <div class="stems-head-tl">
            <div class="stems-ruler" id="stems-ruler"></div>
            <div class="stems-marker-layer" id="stems-marker-layer"></div>
          </div>
        </header>

        <div class="stems-rows" id="stems-rows">
          <div class="stems-empty" id="stems-empty">
            <div class="stems-empty-icon">
              <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" fill="none" width="56" height="56"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
            </div>
            <h3>Sin pistas aún</h3>
            <button type="button" class="stems-quick-btn" id="stems-empty-quick">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><rect x="3" y="4" width="7" height="6" rx="1"/><rect x="14" y="4" width="7" height="6" rx="1"/><rect x="3" y="14" width="18" height="6" rx="1"/></svg>
              Armar una canción en 1 minuto
            </button>
            <p class="stems-empty-sub">Eliges tempo, tono y estructura; LivePads la arma con loops de la Biblioteca.</p>
            <p class="stems-empty-pro">Arrastra stems o usa <button type="button" class="stems-empty-link" id="stems-empty-import">Importar stems</button>.</p>
            <p class="stems-empty-free">Abre la <button type="button" class="stems-empty-link" id="stems-empty-library">Biblioteca</button> y arrastra loops gratis para armar tu secuencia.</p>
          </div>
        </div>

        <div class="stems-playhead" id="stems-playhead"></div>
      </div>
    </main>

    <section class="stems-console" id="stems-console">
      <div class="stems-console-resize" id="stems-console-resize" title="Arrastra para ajustar el alto de la consola" aria-hidden="true"></div>
      <header class="stems-console-header">
        <div class="stems-console-header-left">
          <button class="stems-console-toggle" id="stems-console-toggle" type="button" title="Contraer / expandir consola" aria-label="Contraer consola">
            <span class="stems-console-collapse" id="stems-console-collapse" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="15" height="15"><polyline points="6 9 12 15 18 9"/></svg>
            </span>
            <span class="stems-console-title">Consola</span>
            <span class="stems-console-count" id="stems-console-count">0 pistas</span>
          </button>
          <button class="stems-console-selall" id="stems-console-selall" type="button" title="Seleccionar todas las pistas (Ctrl+A)">Seleccionar todas</button>
          <!-- Grupos por instrumento (batería, voces…): silencio y volumen comunes. -->
          <div class="stems-groups" id="stems-groups" role="group" aria-label="Grupos de pistas" hidden></div>
        </div>
        <div class="stems-console-header-right">
          <span class="stems-save-pill" id="stems-save-pill" hidden>Guardado ✓</span>
          <label class="stems-master">
            <span>Master</span>
            <div class="stems-master-meter" aria-hidden="true">
              <div class="stems-master-meter-fill" id="stems-master-meter"></div>
            </div>
            <input type="range" min="0" max="100" value="85" id="stems-master-vol" class="stems-range stems-range--fill">
            <span class="stems-master-readout" id="stems-master-readout">85%</span>
          </label>
        </div>
      </header>
      <div class="stems-console-strips" id="stems-console-strips"></div>
    </section>

    <!-- Panel del piano virtual (oculto por defecto; lo construye pianoPanel.js). -->
    <section class="stems-piano" id="stems-piano" hidden></section>

    </div><!-- /stems-main -->

    <!-- Barra de multi-selección de pistas (Ctrl/Cmd + clic para elegir varias). -->
    <div class="stems-sel-bar" id="stems-sel-bar" hidden>
      <span class="stems-sel-count">0 pistas seleccionadas</span>
      <button class="stems-sel-del" id="stems-sel-del" type="button">Eliminar</button>
      <button class="stems-sel-clear ui-remove" id="stems-sel-clear" type="button" aria-label="Cancelar selección" title="Cancelar selección (Esc)">✕</button>
    </div>

    <div class="stems-export-overlay" id="stems-export-overlay" hidden>
      <div class="stems-export-panel">
        <h3 id="stems-export-title">Renderizando mezcla…</h3>
        <p id="stems-export-stage" class="stems-export-stage">Preparando audio</p>
        <div class="stems-export-bar"><div class="stems-export-fill" id="stems-export-fill"></div></div>
      </div>
    </div>
  </div>
`;

// HTML5 drag-and-drop reordering between .stems-row elements. The strip
// element on the left of each row is the drag handle (draggable=true).
// On drop we rebuild trackRows order in the DOM + tell the engine so the
// audio routing/console mirror stays in lockstep.
function wireRowReorder(root) {
  const list = root.querySelector('#stems-rows');
  if (!list) return;
  let draggingRow = null;

  list.addEventListener('dragstart', (e) => {
    const strip = e.target.closest('[data-drag-row]');
    if (!strip) return;
    draggingRow = strip.closest('.stems-row');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', draggingRow.dataset.trackId);
    requestAnimationFrame(() => draggingRow.classList.add('is-dragging'));
  });
  list.addEventListener('dragend', () => {
    if (draggingRow) draggingRow.classList.remove('is-dragging');
    draggingRow = null;
    qa('.stems-row.is-drop-target', list).forEach(r => r.classList.remove('is-drop-target'));
  });
  list.addEventListener('dragover', (e) => {
    if (!draggingRow) return;
    e.preventDefault();
    const over = e.target.closest('.stems-row');
    if (!over || over === draggingRow) return;
    const rect = over.getBoundingClientRect();
    const before = (e.clientY - rect.top) < rect.height / 2;
    qa('.stems-row.is-drop-target', list).forEach(r => r.classList.remove('is-drop-target'));
    over.classList.add('is-drop-target');
    if (before) over.parentNode.insertBefore(draggingRow, over);
    else over.parentNode.insertBefore(draggingRow, over.nextSibling);
  });
  list.addEventListener('drop', (e) => {
    e.preventDefault();
    qa('.stems-row.is-drop-target', list).forEach(r => r.classList.remove('is-drop-target'));
    // Persist new order to the engine + console mirror.
    const newOrder = Array.from(list.querySelectorAll('.stems-row')).map(r => r.dataset.trackId);
    engine.reorderTracks(newOrder);
    // Also reorder the console strips so the bottom mixer matches.
    const console = document.getElementById('stems-console-strips');
    if (console) {
      for (const id of newOrder) {
        const c = console.querySelector(`.stems-console-strip[data-track-id="${id}"]`);
        if (c) console.appendChild(c);
      }
    }
    scheduleSave();
  });
}

// Drag-and-drop para reordenar los strips de la consola, espejo de wireRowReorder
// pero en horizontal. El handle es la cabecera del strip (no los controles), para
// no chocar con el fader/pan/mute/solo. En el drop reordenamos el engine y las
// filas del timeline para que ambos lados queden en lockstep.
function wireConsoleReorder(root) {
  const list = root.querySelector('#stems-console-strips');
  if (!list) return;
  let dragging = null;

  list.addEventListener('dragstart', (e) => {
    const handle = e.target.closest('[data-drag-strip]');
    if (!handle) return;
    dragging = handle.closest('.stems-console-strip');
    if (!dragging) return;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragging.dataset.trackId);
    requestAnimationFrame(() => dragging.classList.add('is-dragging'));
  });
  list.addEventListener('dragend', () => {
    if (dragging) dragging.classList.remove('is-dragging');
    dragging = null;
    qa('.stems-console-strip.is-drop-target', list).forEach(s => s.classList.remove('is-drop-target'));
  });
  list.addEventListener('dragover', (e) => {
    if (!dragging) return;
    e.preventDefault();
    const over = e.target.closest('.stems-console-strip');
    if (!over || over === dragging) return;
    const rect = over.getBoundingClientRect();
    const before = (e.clientX - rect.left) < rect.width / 2;   // horizontal
    qa('.stems-console-strip.is-drop-target', list).forEach(s => s.classList.remove('is-drop-target'));
    over.classList.add('is-drop-target');
    if (before) over.parentNode.insertBefore(dragging, over);
    else over.parentNode.insertBefore(dragging, over.nextSibling);
  });
  list.addEventListener('drop', (e) => {
    e.preventDefault();
    qa('.stems-console-strip.is-drop-target', list).forEach(s => s.classList.remove('is-drop-target'));
    const newOrder = Array.from(list.querySelectorAll('.stems-console-strip')).map(s => s.dataset.trackId);
    engine.reorderTracks(newOrder);
    // Espejar el nuevo orden a las filas del timeline.
    const rows = document.getElementById('stems-rows');
    if (rows) {
      for (const id of newOrder) {
        const r = rows.querySelector(`.stems-row[data-track-id="${id}"]`);
        if (r) rows.appendChild(r);
      }
    }
    scheduleSave();
  });
}

// Helper: querySelectorAll relative to a root.
function qa(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

// Master VU meter — animates from the engine's master AnalyserNode.
let meterRAF = null;
let meterLastDecay = 0;
let meterPeakSmoothed = 0;
// VU por pista — pinta el meter de cada strip de la consola (mismo clip-path que
// el master) con ataque rápido / release lento. Se llama desde el loop del master.
// Los elementos van CACHEADOS: querySelectorAll por frame con 10 pistas eran
// ~600 queries DOM/seg. El cache se auto-invalida si cambia el número de strips
// o si algún fill quedó desconectado (strip re-renderizado).
const trackMeterSmoothed = new Map();
let meterEls = null, meterContainer = null;
function getMeterEls() {
  const cont = document.getElementById('stems-console-strips');
  if (!cont) return [];
  const stale = !meterEls || meterContainer !== cont ||
    meterEls.length !== cont.childElementCount ||
    meterEls.some(m => !m.fill.isConnected);
  if (stale) {
    meterContainer = cont;
    meterEls = [...cont.querySelectorAll('.stems-console-strip')].map(strip => ({
      id: strip.dataset.trackId,
      fill: strip.querySelector('.stems-cmeter-fill'),
    })).filter(m => m.id && m.fill);
  }
  return meterEls;
}
function paintTrackMeters(playing) {
  for (const { id, fill } of getMeterEls()) {
    let prev = trackMeterSmoothed.get(id) || 0;
    const lvl = playing ? engine.getTrackLevel(id) : 0;
    prev = lvl > prev ? lvl : prev * 0.85 + lvl * 0.15;
    if (prev < 0.005) prev = 0;
    trackMeterSmoothed.set(id, prev);
    fill.style.clipPath = `inset(${(100 - Math.min(100, prev * 100)).toFixed(1)}% 0 0 0)`;
  }
}

function startMasterMeter() {
  if (meterRAF) return; // already running
  const el = document.getElementById('stems-master-meter');
  if (!el) return;
  // Setea el nivel (0..1) recortando desde arriba con clip-path → compositor,
  // sin layout. inset(100% ...) = 0 (todo recortado); inset(0 ...) = lleno.
  const setLevel = (lvl) => {
    el.style.clipPath = `inset(${100 - Math.min(100, lvl * 100)}% 0 0 0)`;
  };
  const tick = () => {
    if (!engine.isCurrentlyPlaying()) {
      // Decay smoothly to 0, then STOP the loop so it doesn't burn a frame
      // every tick forever (it used to run even back in the Pads workspace).
      if (meterPeakSmoothed > 0.02) {
        meterPeakSmoothed *= 0.9;
        setLevel(meterPeakSmoothed);
        paintTrackMeters(false);
        meterRAF = requestAnimationFrame(tick);
      } else {
        setLevel(0);
        paintTrackMeters(false);
        meterRAF = null; // idle → stop until playback resumes
      }
      return;
    }
    const { peak } = engine.getMasterLevel();
    // Attack fast, release slow — same envelope a real VU has.
    if (peak > meterPeakSmoothed) meterPeakSmoothed = peak;
    else meterPeakSmoothed = meterPeakSmoothed * 0.85 + peak * 0.15;
    setLevel(meterPeakSmoothed);
    paintTrackMeters(true);
    meterRAF = requestAnimationFrame(tick);
  };
  meterRAF = requestAnimationFrame(tick);
}

// Click on any timeline area (ruler, marker layer, or a lane) jumps the
// transport to that time. The sticky-left strip column is excluded — the
// closest() check below scopes it to lanes / head-tl only.
// Arrastrar sobre la REGLA de tiempo crea un rango (silenciar/fade/exportar).
function wireRangeSelect(root) {
  const tl = root.querySelector('.stems-head-tl');
  if (!tl) return;
  tl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('.stems-marker')) return; // no encima de un marcador
    const rect = tl.getBoundingClientRect();
    const t0 = Math.max(0, (e.clientX - rect.left) / PX_PER_SEC);
    let dragging = false;
    const onMove = (ev) => {
      const t = Math.max(0, (ev.clientX - rect.left) / PX_PER_SEC);
      if (!dragging && Math.abs(t - t0) * PX_PER_SEC < 4) return;
      dragging = true;
      rangeStart = t0; rangeEnd = t;
      drawRange();
    };
    const onUp = () => {
      tl.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (!dragging) return; // fue un clic → que lo maneje el seek
      // Tragar el click posterior al drag para que no haga seek.
      tl.addEventListener('click', (ce) => { ce.stopImmediatePropagation(); ce.preventDefault(); }, { capture: true, once: true });
    };
    tl.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });
}

function wireSeekClicks(root) {
  root.addEventListener('click', (e) => {
    // Clic en los controles de la fila (timeline) → enfocar/resaltar la pista
    // también, no solo al clickear el lane. Sin scroll (la fila ya está a la
    // vista) y sin seek (no es una zona de tiempo). Los controles siguen
    // funcionando: solo agregamos el resaltado.
    const stripEl = e.target.closest('.stems-row-strip');
    if (stripEl) {
      const rowS = stripEl.closest('.stems-row');
      if (rowS?.dataset.trackId) locateTrackRow(rowS.dataset.trackId, { scroll: false });
      return;
    }
    if (e.target.closest('.stems-row-remove')) return; // remove button bubbles
    if (e.target.closest('.stems-marker-remove')) return;
    if (e.target.closest('input, select, button')) return;
    const lane = e.target.closest('.stems-row-lane') ||
                 e.target.closest('.stems-head-tl');
    if (!lane) return;
    // Clic en una pista del timeline → también la enfoca/resalta, igual que al
    // hacer clic en su strip de la consola. (El ruler/head-tl no es una pista.)
    const rowEl = lane.closest('.stems-row');
    if (rowEl?.dataset.trackId) locateTrackRow(rowEl.dataset.trackId, { scroll: false });
    const rect = lane.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x < 0) return;
    engine.seek(x / PX_PER_SEC);
    setFollowPaused(false);   // saltar a un punto = volver a seguir el cursor
  });
}

// Continuously keep the playhead at ~30% of the visible lane while
// playing. When the user grabs the scrollbar / wheel-scrolls manually,
// we pause auto-follow so they can inspect the timeline freely. Auto-
// follow resumes the next time they hit Play (or when the playhead
// catches back up to the viewport on its own).
// Keep the playhead visible during playback by scrolling the timeline so
// the cursor stays anchored ~30% from the left of the lane area. Always
// follows while playing (clamped to the scrollable range) so the vertical
// playback bar is never lost off-screen.
// Métricas de layout cacheadas: leer clientWidth/scrollWidth fuerza reflow, así
// que las refrescamos solo cada 250ms (o al cambiar zoom/pistas) en vez de cada
// frame. Esto permite hacer el auto-scroll CADA frame (fluido, en sync con el
// playhead a 60fps) sin el coste de reflow. Antes el scroll iba throttled a
// 30fps y el timeline avanzaba a saltos → se percibía como un parpadeo al ritmo
// del compás (las líneas de grilla "saltaban" cada ~33ms).
let _laneMetrics = { t: -1e9, clientW: 0, scrollW: 0 };
let _lastScrollTarget = -1;   // último scrollLeft que ESCRIBIMOS (evita leerlo por frame)
function invalidateLaneMetrics() { _laneMetrics.t = -1e9; }
// Si el usuario se desplaza a mano (rueda, barra, arrastre) mientras suena, el
// seguimiento se pausa para que pueda recorrer toda la pista; vuelve al darle
// Play, al hacer clic en el timeline o con el botón «Seguir cursor».
let followPaused = false;
function setFollowPaused(on) {
  followPaused = !!on;
  const pill = document.getElementById('stems-follow-pill');
  if (pill) pill.hidden = !(followPaused && engine.isCurrentlyPlaying());
  if (!followPaused) invalidateLaneMetrics();
}
function wireFollowPause() {
  const arrange = document.getElementById('stems-arrange');
  if (!arrange || arrange.dataset.followWired) return;
  arrange.dataset.followWired = '1';
  arrange.addEventListener('scroll', () => {
    if (!engine.isCurrentlyPlaying() || followPaused || zoomRAF) return;
    if (Math.abs(arrange.scrollLeft - _lastScrollTarget) > 4) setFollowPaused(true);
  }, { passive: true });
  const pill = document.createElement('button');
  pill.type = 'button';
  pill.id = 'stems-follow-pill';
  pill.className = 'stems-follow-pill';
  pill.hidden = true;
  pill.title = 'Volver a seguir el cursor de reproducción';
  pill.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21"/><polyline points="7 8 12 3 17 8"/></svg> Seguir cursor';
  pill.onclick = () => setFollowPaused(false);
  const host = arrange.parentElement || arrange;
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  host.appendChild(pill);
}
function autoFollowPlayhead(sec) {
  if (!engine.isCurrentlyPlaying()) return;
  if (followPaused) return;
  const arrange = document.getElementById('stems-arrange');
  if (!arrange) return;
  const now = performance.now();
  if (now - _laneMetrics.t > 250) {
    _laneMetrics = { t: now, clientW: arrange.clientWidth, scrollW: arrange.scrollWidth };
    _lastScrollTarget = arrange.scrollLeft;   // re-sync con la realidad cada 250ms
  }
  const laneW = _laneMetrics.clientW - STRIP_WIDTH;
  if (laneW <= 0) return;
  const headX = STRIP_WIDTH + sec * PX_PER_SEC;
  const anchor = STRIP_WIDTH + laneW * 0.3;
  const maxScroll = Math.max(0, _laneMetrics.scrollW - _laneMetrics.clientW);
  const target = Math.max(0, Math.min(headX - anchor, maxScroll));
  // Comparar contra lo último escrito (no leer scrollLeft cada frame: la
  // lectura fuerza layout si hay estilos pendientes — 60 lecturas/seg gratis).
  if (Math.abs(_lastScrollTarget - target) > 0.5) {
    _lastScrollTarget = target;
    arrange.scrollLeft = target;
  }
}

export function resumeAutoFollow() { setFollowPaused(false); }

// ── Wiring: top bar ────────────────────────────────────────────────
function wireTopbarEvents(root) {
  const bpmInput = root.querySelector('#stems-bpm');
  const sigInput = root.querySelector('#stems-sig');
  // Capture pre-edit BPM so the history entry can revert to it on undo.
  let bpmBefore = bpm;
  bpmInput.addEventListener('focus', () => { bpmBefore = bpm; });
  bpmInput.addEventListener('input', () => {
    const v = parseInt(bpmInput.value, 10);
    if (isFinite(v) && v >= 20 && v <= 300) {
      bpm = v;
      bpmFloat = v; // manual entry → the integer IS the precise tempo
      drawRuler();
      scheduleSave();
    }
  });
  bpmInput.addEventListener('change', () => {
    if (bpm === bpmBefore) return;
    const oldBpm = bpmBefore, newBpm = bpm;
    pushHistory('Cambiar BPM',
      () => { bpm = oldBpm; bpmFloat = oldBpm; bpmInput.value = oldBpm; drawRuler(); scheduleSave(); },
      () => { bpm = newBpm; bpmFloat = newBpm; bpmInput.value = newBpm; drawRuler(); scheduleSave(); }
    );
    bpmBefore = bpm;
  });

  let sigBefore = `${beatsPerBar}/${beatValue}`;
  sigInput.addEventListener('focus', () => { sigBefore = `${beatsPerBar}/${beatValue}`; });
  sigInput.addEventListener('change', () => {
    const m = sigInput.value.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (!m) return;
    const newSig = sigInput.value;
    if (newSig === sigBefore) return;
    const oldSig = sigBefore;
    beatsPerBar = parseInt(m[1], 10);
    beatValue = parseInt(m[2], 10);
    accentPattern = makeDefaultAccent(beatsPerBar);
    renderAccentChips();
    drawRuler();
    scheduleSave();
    pushHistory('Cambiar compás',
      () => {
        const om = oldSig.match(/^(\d+)\s*\/\s*(\d+)$/);
        beatsPerBar = parseInt(om[1], 10); beatValue = parseInt(om[2], 10);
        accentPattern = makeDefaultAccent(beatsPerBar); renderAccentChips();
        sigInput.value = oldSig; drawRuler(); scheduleSave();
      },
      () => {
        beatsPerBar = parseInt(m[1], 10); beatValue = parseInt(m[2], 10);
        accentPattern = makeDefaultAccent(beatsPerBar); renderAccentChips();
        sigInput.value = newSig; drawRuler(); scheduleSave();
      }
    );
    sigBefore = newSig;
  });

  // Play = play/pausa en el mismo botón (como en Pads): el icono alterna en
  // applyPlayingState. Ya no hay botón de pausa exclusivo.
  root.querySelector('#stems-play').onclick = () => {
    if (engine.isCurrentlyPlaying()) engine.pause();
    else { resumeAutoFollow(); engine.play(); }
  };
  root.querySelector('#stems-stop').onclick = () => { resumeAutoFollow(); engine.stop(); };
  const recBtn = root.querySelector('#stems-rec');
  recBtn.onclick = () => toggleTake();
  recBtn.oncontextmenu = (e) => { e.preventDefault(); openTakeMenu(e.clientX, e.clientY); };
  root.querySelector('#stems-rec-menu').onclick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    openTakeMenu(r.left, r.bottom + 4);
  };
  // La barra se compacta según SU ancho (con los laterales abiertos puede ser
  // estrecha en una pantalla grande). Solo actúa al cambiar de tamaño.
  const sbDeck = root.querySelector('.stems-deck.sb');
  if (sbDeck && 'ResizeObserver' in window) {
    new ResizeObserver(([e]) => {
      const w = e.contentRect.width;
      if (!w) return;
      sbDeck.classList.toggle('sb--md', w < 1580);
      sbDeck.classList.toggle('sb--sm', w < 1300);
      sbDeck.classList.toggle('sb--xs', w < 1150);
      scheduleFitStemsBar(sbDeck);
    }).observe(sbDeck);
  }
  // Barra simple: oculta las herramientas de ensayo y de click (.sb-adv). Solo es
  // visual: los atajos de teclado y el mapeo MIDI de esos controles siguen activos.
  const toolsToggle = root.querySelector('#stems-tools-toggle');
  if (toolsToggle && sbDeck) {
    const paintTools = (simple) => {
      sbDeck.classList.toggle('is-simple', simple);
      toolsToggle.classList.toggle('is-on', simple);
      toolsToggle.setAttribute('aria-pressed', simple ? 'true' : 'false');
    };
    let simple = false;
    try { simple = localStorage.getItem('stems-tools-simple') === '1'; } catch {}
    paintTools(simple);
    toolsToggle.onclick = () => {
      simple = !simple;
      try { localStorage.setItem('stems-tools-simple', simple ? '1' : '0'); } catch {}
      paintTools(simple);
      fitStemsBar(sbDeck);
    };
  }
  // Volver al inicio SIN detener: si está sonando, sigue desde 0; si está en
  // pausa, queda en 0. (Stop, en cambio, detiene.)
  root.querySelector('#stems-restart').onclick = () => { resumeAutoFollow(); engine.seek(0); };
  root.querySelector('#stems-bpm-detect').onclick = onDetectBpm;
  // Multiplicador del click (1x / 2x): 2x dobla el tiempo (corcheas). Si ya hay
  // click generado, se regenera al nuevo tiempo al instante.
  root.querySelectorAll('.stems-mult-btn').forEach((btn) => {
    btn.onclick = () => {
      const m = parseInt(btn.dataset.mult, 10) || 1;
      if (m === clickMultiplier) return;
      clickMultiplier = m;
      root.querySelectorAll('.stems-mult-btn').forEach(b => b.classList.toggle('is-on', b === btn));
      const clickId = engine.findTrackByKind('click');
      if (clickId) regenerateClickTrack(clickId);
      scheduleSave();
    };
  });

  // El metrónomo vive en el topbar global (#btn-metro-pads, vía app.js).

  // Buttons animate too, anchored to the centre of the visible lane area.
  const zoomBtnAnchorX = () => {
    const arrange = document.getElementById('stems-arrange');
    if (!arrange) return 0;
    const r = arrange.getBoundingClientRect();
    return r.left + STRIP_WIDTH + (r.width - STRIP_WIDTH) / 2;
  };
  const stepZoom = (mult) => {
    const base = zoomRAF ? zoomTarget : PX_PER_SEC;
    animateZoomTo(base * mult, zoomBtnAnchorX());
  };
  // (Los botones de zoom/altura se quitaron; el control va por rueda+teclado.
  //  stepZoom queda para Alt+rueda y los atajos.)
  root.querySelector('#stems-zoom-in')?.addEventListener('click', () => stepZoom(1.5));
  root.querySelector('#stems-zoom-out')?.addEventListener('click', () => stepZoom(1 / 1.5));
  root.querySelector('#stems-row-taller')?.addEventListener('click', () => setRowHeight(ROW_HEIGHT + 14));
  root.querySelector('#stems-row-shorter')?.addEventListener('click', () => setRowHeight(ROW_HEIGHT - 14));
  root.querySelector('#stems-help')?.addEventListener('click', openShortcutsCheatSheet);
  wireToolbarPopover(root.querySelector('#stems-snap-trigger'), root.querySelector('#stems-snap-pop'));
  // La opción activa se marca al abrir el menú (antes solo al cambiarla, así que
  // al arrancar no aparecía marcada ninguna).
  root.querySelector('#stems-snap-trigger')?.addEventListener('click', () => paintSnapUI());
  paintSnapUI();
  root.querySelector('#stems-snap-pop').addEventListener('click', (e) => {
    const opt = e.target.closest('[data-snap]');
    if (!opt) return;
    if (opt.dataset.snap === 'off') setSnapEnabled(false);
    else { snapDivision = opt.dataset.snap; setSnapEnabled(true); }
  });

  // Alt+wheel  → horizontal zoom (anchored on the cursor X for natural feel)
  // Ctrl+wheel → row height (stack tighter / stretch taller)
  const arrange = root.querySelector('#stems-arrange');
  arrange.addEventListener('wheel', (e) => {
    if (e.altKey) {
      e.preventDefault();
      // Smooth, speed-proportional zoom: normalise deltaY across mouse-wheel
      // (lines/pages) and trackpad (pixels), then an exponential factor so a
      // single notch is a gentle ~12% step instead of compounding 1.15× jumps.
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 16;        // lines → ~px
      else if (e.deltaMode === 2) dy *= 100;  // pages → ~px
      dy = Math.max(-100, Math.min(100, dy)); // clamp a single event
      const factor = Math.exp(-dy * 0.0009);
      // Accumulate onto the pending target so rapid notches glide together.
      const base = zoomRAF ? zoomTarget : PX_PER_SEC;
      animateZoomTo(base * factor, e.clientX);
    } else if (e.ctrlKey) {
      e.preventDefault();
      setRowHeight(ROW_HEIGHT + (e.deltaY < 0 ? 14 : -14));
    }
  }, { passive: false });
}

// Auto-detect BPM from the first imported (non-click, non-guide) track.
// Corre detectTempoMeter en un Web Worker (la STFT congela el UI ~100-300ms
// en el hilo principal). Los canales se COPIAN antes de transferir: transferir
// el Float32Array original detacharía el buffer del engine y rompería el audio.
// Si el worker no levanta, cae al camino síncrono de siempre.
function detectTempoMeterAsync(buf) {
  return new Promise((resolve) => {
    let worker;
    try {
      worker = new Worker(new URL('./bpmWorker.js', import.meta.url), { type: 'module' });
    } catch (_) { resolve(detectTempoMeter(buf)); return; }
    const left = buf.getChannelData(0).slice();
    const right = buf.numberOfChannels > 1 ? buf.getChannelData(1).slice() : null;
    const transfers = [left.buffer]; if (right) transfers.push(right.buffer);
    worker.onmessage = (e) => { resolve(e.data); worker.terminate(); };
    worker.onerror = () => { try { worker.terminate(); } catch (_) {} resolve(detectTempoMeter(buf)); };
    worker.postMessage({ left, right, sampleRate: buf.sampleRate }, transfers);
  });
}

// Cheap autocorrelation under the hood — see bpmDetector.js. The user
// confirms the detected value before we overwrite the current BPM,
// since the algorithm can land on the wrong octave for sparse material.
function onDetectBpm() {
  const stemTrack = engine.getTracks().find(t => t.kind === 'stem');
  if (!stemTrack) {
    toast('Importa primero un stem para detectar el BPM.', 'warning');
    return;
  }
  const btn = document.getElementById('stems-bpm-detect');
  if (btn) { btn.disabled = true; btn.textContent = 'Analizando…'; }
  // Dos RAFs para que la pintura del texto ocurra ANTES del crunch (un solo
  // RAF a veces se intercala con el trabajo y el flash sigue siendo visible).
  requestAnimationFrame(() => requestAnimationFrame(async () => {
    try {
      const buf = engine.getTrackBuffer(stemTrack.id);
      // Modelo de pulsos (Beat This!) si está instalado; si no, el detector clásico.
      let result = null;
      const r = await analyzeBeats(buf, stemBeatKey(stemTrack.id, buf)).catch(() => null);
      if (r && r.bpm > 0) {
        // El modelo cuenta el pulso que se SIENTE; la secuencia puede contarse a
        // otro nivel (en corcheas, al doble…). Si el BPM que ya tiene el proyecto
        // es ese mismo tempo a otro nivel (×½ ⅔ 1½ 2 3), se respeta ese nivel.
        let bf = r.bpm, level = 1;
        const hint = bpmFloat || bpm || 0;
        if (hint > 0) {
          for (const k of [1, 2, 1.5, 0.5, 2 / 3, 3, 1 / 3]) {
            const c = r.bpm * k;
            if (c >= 40 && c <= 260 && Math.abs(c - hint) / hint < 0.04 && Math.abs(c - hint) / hint < Math.abs(bf - hint) / hint) { bf = c; level = k; }
          }
        }
        bf = Math.round(bf * 1000) / 1000;
        result = { bpm: Math.round(bf), bpmFloat: bf, signature: level === 1 ? `${r.beatsPerBar || 4}/4` : `${beatsPerBar}/${beatValue}` };
      } else {
        result = await detectTempoMeterAsync(buf);
      }
      if (!result || !result.bpm) {
        toast('No se pudo detectar un BPM claro. Prueba con una pista más percusiva (drums, click, bajo).', 'warning');
        return;
      }
      const detected = result.bpm;
      const detectedSig = result.signature || `${beatsPerBar}/${beatValue}`;
      const detectedFloat = result.bpmFloat || detected;
      const oldBpm = bpm, oldBpmFloat = bpmFloat, oldSig = `${beatsPerBar}/${beatValue}`;
      // Se compara con decimales: 185,24 y 185 se ven iguales, pero en 5 minutos
      // el click se correría casi medio segundo.
      if (Math.abs(detectedFloat - (bpmFloat || bpm)) < 0.02 && detectedSig === oldSig) {
        toast(`Ya coincide con lo actual (${detected} BPM, ${oldSig}).`, 'info');
        return;
      }
      const fmtBpm = (f, i) => (f && Math.abs(f - i) > 0.004 ? String(Math.round(f * 100) / 100) : String(i));
      const ok = await confirmDialogAsync({
        title: 'Aplicar BPM detectado',
        message: `Detectado: ${fmtBpm(detectedFloat, detected)} BPM · compás ${detectedSig}. ¿Aplicarlo?\nActual: ${fmtBpm(oldBpmFloat, oldBpm)} BPM · ${oldSig}.`,
        confirmLabel: 'Aplicar', danger: false,
      });
      if (!ok) return;

      const apply = (b, sig, bFloat) => {
        bpm = b;
        bpmFloat = bFloat || b;
        const [bp, bv] = sig.split('/').map(n => parseInt(n, 10));
        if (bp) beatsPerBar = bp;
        if (bv) beatValue = bv;
        accentPattern = makeDefaultAccent(beatsPerBar);
        renderAccentChips();
        const input = document.getElementById('stems-bpm');
        if (input) input.value = b;
        const sigSel = document.getElementById('stems-sig');
        if (sigSel) sigSel.value = sig;
        drawRuler();
      };
      apply(detected, detectedSig, detectedFloat);
      pushHistory('Detectar BPM y compás',
        () => { apply(oldBpm, oldSig, oldBpmFloat); scheduleSave(); },
        () => { apply(detected, detectedSig, detectedFloat); scheduleSave(); }
      );
      scheduleSave();
    } catch (e) {
      console.error('BPM detection failed:', e);
      toast('Error detectando BPM: ' + (e.message || e));
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="11" height="11"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg> Detectar`;
      }
    }
  }));
}

function clampPx(v) { return Math.max(PX_PER_SEC_MIN, Math.min(PX_PER_SEC_MAX, v)); }

// Instant zoom (used on project load). Interactive zoom uses animateZoomTo.
function setZoom(next) {
  PX_PER_SEC = clampPx(next);
  const readout = document.getElementById('stems-zoom-readout');
  if (readout) readout.textContent = `${Math.round((PX_PER_SEC / 40) * 100)}%`;
  refreshTimelineWidth();
  scheduleSave();
}

// Smooth, anchor-preserving zoom: glide PX_PER_SEC toward a target over a few
// frames so wheel notches feel continuous instead of snapping. During the
// glide the existing waveform bitmaps are cheaply CSS-stretched (no peak
// recompute); a single crisp redraw runs when the glide settles.
let zoomTarget = PX_PER_SEC;
let zoomRAF = 0;
let zoomAnchorSec = 0;       // audio time to keep under the anchor point
let zoomAnchorOffsetX = 0;   // anchor X relative to the arrange left edge

function animateZoomTo(target, anchorClientX) {
  const arrange = document.getElementById('stems-arrange');
  if (!arrange) { setZoom(target); return; }
  zoomTarget = clampPx(target);
  const rectLeft = arrange.getBoundingClientRect().left;
  zoomAnchorOffsetX = anchorClientX - rectLeft;
  zoomAnchorSec = (arrange.scrollLeft + zoomAnchorOffsetX - STRIP_WIDTH) / PX_PER_SEC;
  if (zoomRAF) return; // already gliding; new target picked up next frame

  const tick = () => {
    const diff = zoomTarget - PX_PER_SEC;
    const done = Math.abs(diff) < 0.5;
    PX_PER_SEC = done ? zoomTarget : clampPx(PX_PER_SEC + diff * 0.28);
    applyZoomFrame(arrange, done);
    if (done) { zoomRAF = 0; scheduleSave(); }
    else zoomRAF = requestAnimationFrame(tick);
  };
  zoomRAF = requestAnimationFrame(tick);
}

function applyZoomFrame(arrange, crisp) {
  const readout = document.getElementById('stems-zoom-readout');
  if (readout) readout.textContent = `${Math.round((PX_PER_SEC / 40) * 100)}%`;
  const inner = document.getElementById('stems-arrange-inner');
  const w = projectWidthPx();
  const tl = inner && inner.querySelector('.stems-head-tl');
  if (tl) tl.style.width = `${w}px`;
  for (const [id, entry] of trackRows) {
    entry.lane.style.width = `${w}px`;
    if (crisp) {
      drawTrackWaveform(id);
    } else {
      // cheap: stretch the existing bitmap via CSS, no peak recompute
      const buffer = engine.getTrackBuffer(id);
      if (buffer) {
        entry.canvas.style.width = `${Math.ceil(buffer.duration * PX_PER_SEC)}px`;
        entry.canvas.style.transform = `translateX(${(engine.getTrackOffset(id) || 0) * PX_PER_SEC}px)`;
        if (entry.clipEls) layoutClipOverlay(id);
      }
    }
  }
  drawRuler();
  redrawMarkers();
  syncLoopRegion();
  const head = document.getElementById('stems-playhead');
  if (head) head.style.transform = `translateX(${STRIP_WIDTH + engine.getCurrentSec() * PX_PER_SEC}px)`;
  // keep the anchored audio time pinned under the cursor
  arrange.scrollLeft = zoomAnchorSec * PX_PER_SEC + STRIP_WIDTH - zoomAnchorOffsetX;
}

function setRowHeight(next) {
  ROW_HEIGHT = Math.max(ROW_HEIGHT_MIN, Math.min(ROW_HEIGHT_MAX, next));
  // Update CSS variable so every row + its canvas pick up the new height.
  document.documentElement.style.setProperty('--stems-row-height', `${ROW_HEIGHT}px`);
  const rh = document.getElementById('stems-rowh-readout');
  if (rh) rh.textContent = `${Math.round((ROW_HEIGHT / 64) * 100)}%`; // 64px = 100%
  redrawAllWaveforms();
  scheduleSave();
}

// Menú desplegable de la barra (Generar, Exportar): position:fixed calculado
// contra el botón para escapar del overflow:hidden del .stems-deck; se cierra
// al hacer clic fuera o al elegir una acción.
function wireToolbarPopover(trigger, pop) {
  if (!trigger || !pop) return;
  const close = () => {
    pop.classList.add('hidden');
    trigger.setAttribute('aria-expanded', 'false');
    document.removeEventListener('mousedown', onDoc, true);
  };
  const onDoc = (ev) => {
    if (trigger.contains(ev.target) || pop.contains(ev.target)) return;
    close();
  };
  trigger.onclick = (e) => {
    e.stopPropagation();
    if (!pop.classList.contains('hidden')) { close(); return; }
    pop.classList.remove('hidden');
    trigger.setAttribute('aria-expanded', 'true');
    const r = trigger.getBoundingClientRect();
    pop.style.left = `${r.left}px`;
    pop.style.top  = `${r.bottom + 4}px`;
    requestAnimationFrame(() => {
      const pr = pop.getBoundingClientRect();
      if (pr.right > window.innerWidth) pop.style.left = `${window.innerWidth - pr.width - 8}px`;
    });
    setTimeout(() => document.addEventListener('mousedown', onDoc, true), 0);
  };
  pop.addEventListener('click', (e) => {
    if (e.target.closest('button')) close();
  });
}

// ── Wiring: arrange + actions ──────────────────────────────────────
function wireArrangeEvents(root) {
  const fileInput = root.querySelector('#stems-file-input');
  // El plan se comprueba ANTES de abrir el selector de archivos (importFiles lo
  // vuelve a comprobar para el arrastre y las importaciones pendientes).
  const pickFiles = () => { if (proOnly('Importar tus propios audios')) fileInput.click(); };
  root.querySelector('#stems-import').onclick = pickFiles;
  // Same trigger from the inline "Importar stems" link inside the empty state
  // (uses event delegation since the empty state is recreated on resetProject).
  root.addEventListener('click', (e) => {
    if (e.target.closest('#stems-empty-import')) pickFiles();
  });
  fileInput.onchange = (e) => importFiles(e.target.files);

  const masterEl = root.querySelector('#stems-master-vol');
  const masterReadout = root.querySelector('#stems-master-readout');
  const paintMaster = (pct) => {
    masterEl.style.setProperty('--fill', `${pct}%`);
    if (masterReadout) masterReadout.textContent = `${pct}%`;
  };
  paintMaster(parseInt(masterEl.value, 10));
  masterEl.oninput = (e) => {
    const pct = parseInt(e.target.value, 10);
    const v = pct / 100;
    engine.setMasterVolume(v);
    paintMaster(pct);
    scheduleSave();
    document.dispatchEvent(new CustomEvent('livepads:master-vol-change', {
      detail: { value: v, source: 'stems' }
    }));
  };
  document.addEventListener('livepads:master-vol-change', (e) => {
    if (e.detail.source === 'stems') return;
    const pct = Math.round(e.detail.value * 100);
    masterEl.value = pct;
    engine.setMasterVolume(e.detail.value);
    paintMaster(pct);
  });

  const projToggle = root.querySelector('#stems-proj-toggle');
  const projDropdown = root.querySelector('#stems-proj-dropdown');
  projToggle.onclick = (e) => {
    e.stopPropagation();
    const willOpen = projDropdown.hidden;
    projDropdown.hidden = !willOpen;
    if (willOpen) {
      // Posiciona en coords absolutas porque el dropdown ahora es
      // position:fixed (escape del overflow:hidden del .stems-deck).
      const r = projToggle.getBoundingClientRect();
      projDropdown.style.left = `${r.left}px`;
      projDropdown.style.top  = `${r.bottom + 4}px`;
      requestAnimationFrame(() => {
        const dr = projDropdown.getBoundingClientRect();
        if (dr.right > window.innerWidth) projDropdown.style.left = `${window.innerWidth - dr.width - 8}px`;
      });
    }
  };
  document.addEventListener('mousedown', (e) => {
    if (!projDropdown.hidden && !projDropdown.contains(e.target) && !projToggle.contains(e.target)) {
      projDropdown.hidden = true;
    }
  });
  projDropdown.addEventListener('click', async (e) => {
    const cmd = e.target.closest('[data-proj-cmd]')?.dataset.projCmd;
    if (!cmd) return;
    projDropdown.hidden = true;
    if (cmd === 'new') {
      if (engine.getTracks().length === 0 && markers.length === 0) return;
      const ok = await confirmDialogAsync({
        title: 'Vaciar proyecto',
        message: '¿Vaciar el proyecto actual? Esta acción no se puede deshacer.',
        confirmLabel: 'Vaciar', danger: true,
      });
      if (!ok) return;
      await resetProject();
    } else if (cmd === 'save-as') {
      openSaveAsModal();
    } else if (cmd === 'open') {
      openProjectsModal();
    } else if (cmd === 'export-tracks') {
      exportTracksZip();
    } else if (cmd === 'mtlib') {
      import('./multitrackLibrary.js').then((m) => m.openMultitrackLibrary());
    } else if (cmd === 'rpp') {
      importReaperSession();
    } else if (cmd === 'rpp-export') {
      exportReaperSession();
    } else if (cmd === 'tpl-save') {
      const n = engine.getTracks().length;
      if (!n) { showToast('Importa pistas y deja la mezcla como te gusta; después guárdala como plantilla.', 'info'); return; }
      openSaveTemplate(n, (name, asDefault) => {
        storeTemplate(buildTemplate(name, engine.getTracks()), asDefault);
        showToast(`Plantilla «${name}» guardada${asDefault ? ': se aplicará sola al cargar las pistas de una canción' : ''}.`, 'success');
      });
    } else if (cmd === 'tpl-apply') {
      if (!engine.getTracks().length) { showToast('No hay pistas a las que aplicar una plantilla.', 'info'); return; }
      openTemplatePicker((tpl) => applyMixTemplate(tpl));
    }
  });

  // Zoom con botones (además de Alt+rueda).
  const zoomBy = (factor) => {
    const arrange = document.getElementById('stems-arrange');
    if (!arrange) return;
    const r = arrange.getBoundingClientRect();
    animateZoomTo(PX_PER_SEC * factor, r.left + r.width / 2);
  };
  root.querySelector('#stems-zoom-in')?.addEventListener('click', () => zoomBy(1.35));
  root.querySelector('#stems-zoom-out')?.addEventListener('click', () => zoomBy(1 / 1.35));
  root.querySelector('#stems-zoom-fit')?.addEventListener('click', () => {
    const arrange = document.getElementById('stems-arrange');
    const dur = projectDurationSec();
    if (!arrange || !dur) return;
    setZoom((arrange.clientWidth - STRIP_WIDTH - 40) / dur);
    arrange.scrollLeft = 0;
    requestAnimationFrame(() => { for (const id of trackRows.keys()) drawTrackWaveform(id); });
  });

  root.querySelector('#stems-export').onclick = async () => {
    if (engine.getTracks().length === 0) return;
    await runExport();
  };
  // Mezcla «por salidas»: click + guía a la izquierda, banda a la derecha.
  const splitBtn = root.querySelector('#stems-export-split');
  if (splitBtn) splitBtn.onclick = async () => {
    const all = engine.getTracks();
    if (!all.length) return;
    if (!all.some((t) => t.kind === 'click' || t.kind === 'guide')) {
      toast('Para esta exportación hace falta una pista de click o de guía (el lado izquierdo quedaría en silencio). Añade el click con «+ Pista».');
      return;
    }
    await runExport({ splitGuide: true, suggestedName: `${projectName || 'mezcla'} (click izq - banda der)` });
  };
  const saveStemsBtn = root.querySelector('#stems-save-song-stems');
  if (saveStemsBtn) saveStemsBtn.onclick = saveTimelineAsSongStems;

  root.querySelector('#stems-assign').onclick = async () => {
    if (engine.getTracks().length === 0) return;
    if (!proOnly('Asignar la mezcla a una canción')) return;
    // Elegir la canción + slot ANTES de renderizar: el picker aparece al
    // instante y, si se cancela, no se desperdicia el render de la mezcla.
    const choice = await pickSongAndSlot();
    if (!choice) return;
    await runExport({ assign: true, target: choice });
  };

  // Selector de tonalidad del proyecto. El usuario PICKEA la tonalidad
  // efectiva (lo que oye); internamente guardamos la "original" para que
  // las armonías diatónicas y el display sigan coherentes cuando se
  // transponga con TONO.
  const keySel = root.querySelector('#stems-key');
  if (keySel) {
    paintEffectiveKeyUI();
    keySel.onchange = () => {
      const effective = keySel.value || null;
      const old = projectKey;
      // Si transpose está en +N, lo que el usuario picó (efectiva) ES
      // (original + N). Para guardar original = picked - N.
      projectKey = effective ? transposeKey(effective, -currentStemsPitch) : null;
      pushHistory('Cambiar tonalidad',
        () => { projectKey = old; paintEffectiveKeyUI(); scheduleSave(); },
        () => { projectKey = effective ? transposeKey(effective, -currentStemsPitch) : null; paintEffectiveKeyUI(); scheduleSave(); }
      );
      scheduleSave();
    };
  }

  // Grupo de tono master.
  const pitchUp = root.querySelector('#stems-pitch-up');
  const pitchDown = root.querySelector('#stems-pitch-down');
  const pitchVal = root.querySelector('#stems-pitch-val');
  // ▼/▲ solo ajustan el valor PENDIENTE (sin procesar). El render offline (caro)
  // se dispara una sola vez con el botón "Aplicar". Doble clic resetea (a 0 es
  // instantáneo, restaura los originales).
  if (pitchUp)   pitchUp.onclick   = () => adjustPendingPitch(1);
  if (pitchDown) pitchDown.onclick = () => adjustPendingPitch(-1);
  if (pitchVal)  pitchVal.ondblclick = () => { pendingPitch = 0; setStemsPitchShift(0); };
  const pitchApply = root.querySelector('#stems-pitch-apply');
  if (pitchApply) pitchApply.onclick = () => {
    if (pendingPitch === 0) { setStemsPitchShift(0); return; }
    // Modal: elegir qué pistas transponer (deja fuera click/guía por defecto).
    openTransposeSelectModal(pendingPitch, (onlyIds) => {
      if (!onlyIds) return; // cancelado
      setStemsPitchShift(pendingPitch, { onlyIds });
    });
  };

  // Popover "Generar" — agrupa Click + Guía para descongestionar la fila.
  wireToolbarPopover(root.querySelector('#stems-generators-trigger'), root.querySelector('#stems-generators-pop'));
  wireToolbarPopover(root.querySelector('#stems-export-trigger'), root.querySelector('#stems-export-pop'));

  root.querySelector('#stems-add-click').onclick = () => onAddClickTrack();
  root.querySelector('#stems-add-marker').onclick = () => onAddMarker();
  root.querySelector('#stems-detect-sections').onclick = () => onDetectSections();
  root.querySelector('#stems-clear-markers').onclick = () => onClearMarkers();
  root.querySelector('#stems-rebuild-guide').onclick = () => onRebuildGuide();
  root.querySelector('#stems-loop-toggle').onclick = () => toggleLoop();
  root.querySelector('#stems-sec-prev')?.addEventListener('click', () => jumpSection(-1));
  root.querySelector('#stems-sec-next')?.addEventListener('click', () => jumpSection(1));
  root.querySelector('#stems-sec-loop')?.addEventListener('click', () => toggleSectionLoop());

  // Loop A-B "libres" — dropear al tiempo actual, doble-clic para limpiar.
  // Si después de setear ambos el loop no estaba activo, lo activamos
  // automáticamente: el usuario quería loop, no marcar puntos por nada.
  const loopABtn = root.querySelector('#stems-loop-a');
  const loopBBtn = root.querySelector('#stems-loop-b');
  if (loopABtn) {
    loopABtn.onclick = () => {
      freeLoopA = engine.getCurrentSec();
      if (freeLoopA != null && freeLoopB != null && !loopEnabled) {
        loopEnabled = true;
      }
      syncLoopRegion();
      scheduleSave();
    };
    loopABtn.ondblclick = () => {
      freeLoopA = null;
      syncLoopRegion();
      scheduleSave();
    };
  }
  if (loopBBtn) {
    loopBBtn.onclick = () => {
      freeLoopB = engine.getCurrentSec();
      if (freeLoopA != null && freeLoopB != null && !loopEnabled) {
        loopEnabled = true;
      }
      syncLoopRegion();
      scheduleSave();
    };
    loopBBtn.ondblclick = () => {
      freeLoopB = null;
      syncLoopRegion();
      scheduleSave();
    };
  }

  // Velocidad de estudio: baja el tempo sin tocar la afinación (el motor
  // compensa el tono). Se guarda con el proyecto para retomar donde quedaste.
  const speedSel = root.querySelector('#stems-speed');
  if (speedSel) {
    speedSel.onchange = async () => {
      playSpeed = parseFloat(speedSel.value) || 1;
      await engine.setPlaybackRate(playSpeed);
      paintSpeed();
      scheduleSave();
    };
  }

  const nameInput = root.querySelector('#stems-project-name');
  nameInput.addEventListener('input', () => {
    projectName = nameInput.value.trim() || 'Mi proyecto';
    scheduleSave();
  });
  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); nameInput.blur(); }
  });

  // Drag-and-drop file import — ONLY reacts to real files dragged from
  // the OS. Internal track-reorder drags carry no 'Files' type, so the
  // import dropzone overlay no longer lights up the whole workspace when
  // you reorder a row.
  const isFileDrag = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');
  ['dragenter', 'dragover'].forEach(evt => {
    root.addEventListener(evt, (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      root.classList.add('is-dragover');
    });
  });
  ['dragleave', 'drop'].forEach(evt => {
    root.addEventListener(evt, (e) => {
      if (evt === 'dragleave' && e.target !== root) return;
      root.classList.remove('is-dragover');
    });
  });
  root.addEventListener('drop', (e) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    importFiles(e.dataTransfer.files);
  });
}

function refreshSectionDropdown() {
  const sel = document.getElementById('stems-section-select');
  if (!sel) return;
  sel.innerHTML = SECTION_CUES.map(c => `<option value="${c.id}">${c.label}</option>`).join('');
}
function refreshClickSoundDropdown() {
  const sel = document.getElementById('stems-click-sound');
  if (!sel) return;
  sel.innerHTML = getClickSounds().map(c => `<option value="${c.id}">${c.label}</option>`).join('');
  sel.value = clickSoundId;
  sel.onchange = (e) => {
    clickSoundId = e.target.value;
    scheduleSave();
  };
}

// Beat-accent chips — one per beat in the bar. Click to toggle which beats
// carry the accent sample. Rebuilt whenever beatsPerBar changes.
function renderAccentChips() {
  const box = document.getElementById('stems-accent');
  if (!box) return;
  if (accentPattern.length !== beatsPerBar) accentPattern = makeDefaultAccent(beatsPerBar);
  box.innerHTML = '';
  for (let i = 0; i < beatsPerBar; i++) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'stems-accent-chip' + (accentPattern[i] ? ' is-on' : '');
    chip.textContent = String(i + 1);
    chip.title = `Tiempo ${i + 1} — clic para acentuar`;
    chip.onclick = () => {
      accentPattern[i] = !accentPattern[i];
      chip.classList.toggle('is-on', accentPattern[i]);
      scheduleSave();
    };
    box.appendChild(chip);
  }
}

// ── Import + track strip rendering ────────────────────────────────
// Estado de la importación en curso, para poder cancelarla con Esc si se
// queda colgada (antes había que recargar toda la interfaz con Ctrl+R).
let importInProgress = false;
let importAbort = false;

// Cancela la importación en curso: oculta el overlay al instante y marca el
// abort para que el bucle corte en el próximo archivo. La invoca el pánico de
// Esc (stemsPanicStop). No-op si no hay importación activa.
export function cancelImport() {
  if (!importInProgress) return false;
  importAbort = true;
  hideImportOverlay();
  toast('Importación cancelada', 'info');
  return true;
}

// Aviso ANTES de cargar: cuánta memoria ocupará el proyecto con estos archivos y si
// es demasiado para este equipo. Un multitrack grande en un PC modesto podía dejar
// la app sin memoria a mitad de la carga. Devuelve false si la persona cancela.
async function confirmMemoryFor(files) {
  try {
    let add = 0;
    for (const f of files) {
      let header = null;
      if (/\.wave?$/i.test(f.name)) { try { header = await f.slice(0, 64).arrayBuffer(); } catch (_) {} }
      add += estimateDecodedBytes(f.name, f.size, header);
    }
    const have = engine.getTracks().reduce((n, t) => n + decodedBytesOfSeconds(t.durationSec || 0), 0);
    const risk = memoryRisk(have + add, navigator.deviceMemory || 4);
    if (!risk.risky) return true;
    const gb = (n) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10).toString().replace('.', ',');
    return await confirmDialogAsync({
      title: 'Proyecto muy pesado para este equipo',
      message: `Con ${files.length === 1 ? 'esta pista' : `estas ${files.length} pistas`} el proyecto ocupará unos ${gb(risk.totalGb)} GB de memoria`
        + `${have ? ` (ya hay ${gb(have / 1024 ** 3)} GB cargados)` : ''}. `
        + `En este equipo${risk.deviceGb < 8 ? ` (${gb(risk.deviceGb)} GB de RAM)` : ''} puede ir lento o cerrarse. `
        + 'Para aligerarlo: carga menos pistas a la vez, usa pistas más cortas o junta las que no vayas a mezclar por separado.',
      confirmLabel: 'Cargar de todos modos', cancelLabel: 'Cancelar', danger: false,
    });
  } catch (_) { return true; }   // si la cuenta falla, no se bloquea la importación
}

async function importFiles(fileList) {
  if (!fileList || !fileList.length) return;
  if (!proOnly('Importar tus propios audios')) return;
  const files = Array.from(fileList).filter(f =>
    f.type.startsWith('audio/') || /\.(wav|mp3|ogg|aac|m4a|flac)$/i.test(f.name)
  );
  if (!files.length) return;
  if (importBusy()) return;
  if (!(await confirmMemoryFor(files))) return;

  importInProgress = true;
  importAbort = false;
  showImportOverlay(files.length);
  // Yield two frames so the overlay actually paints before we hit the
  // synchronous-heavy decode work (decodeAudioData can briefly block).
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

  try {
    // FASE 1 — leer los BYTES de todos los archivos cuanto antes, mientras las
    // referencias del drag/drop siguen frescas. Si se intercala el trabajo
    // pesado (decodificar + guardar) entre lecturas, las referencias de los
    // últimos archivos expiran y file.arrayBuffer() falla con NotReadableError
    // ("...permission problems after a reference to a file was acquired").
    // EN PARALELO: leer es I/O, en serie agregaba demora; así la fase es casi
    // instantánea y las pistas empiezan a aparecer enseguida en la fase 2.
    updateImportOverlay(0, files.length, 'Leyendo archivos…');
    await new Promise(r => requestAnimationFrame(r)); // que pinte el overlay
    const settled = await Promise.all(files.map(async (file) => {
      try {
        return { name: file.name, arrayBuffer: await file.arrayBuffer() };
      } catch (err) {
        console.error('Failed to read', file.name, err);
        const raw = String(err && err.message || err);
        toast(/could not be read|NotReadable|permission|reference to a file/i.test(raw)
          ? `No se pudo leer "${file.name}": el archivo dejó de ser accesible durante la importación (pudo moverse, renombrarse o bloquearse). Vuelve a arrastrarlo e inténtalo de nuevo.`
          : `No se pudo leer "${file.name}": ${raw}`);
        return null;
      }
    }));
    const loaded = settled.filter(Boolean);

    // FASE 2 — decodificar + guardar + agregar pista. Ya no se tocan los File,
    // así que no importa cuánto tarde. Liberamos cada buffer al terminarlo.
    let done = 0;
    for (const item of loaded) {
      if (importAbort) break;
      try {
        updateImportOverlay(done, loaded.length, item.name);
        await new Promise(r => requestAnimationFrame(r));
        const id = `t${nextTrackId++}`;
        const { kind, name } = detectStemRole(item.name);
        await engine.addTrack({ id, name, arrayBuffer: item.arrayBuffer, kind });
        engine.setTrackColor(id, STEM_ROLE_COLORS[kind] || nextStemColor());
        const savedPath = await projectStore.saveStem(id, item.name, item.arrayBuffer);
        appendTrackRow(id, savedPath);
      } catch (err) {
        console.error('Failed to import', item.name, err);
        const raw = String(err && err.message || err);
        // El error nativo de decode ("Unable to decode audio data") no le dice
        // nada al usuario; lo traducimos a algo accionable.
        const msg = /decode/i.test(raw)
          ? `No se pudo importar "${item.name}": formato de audio no soportado o archivo dañado. Prueba a reexportarlo como WAV 16-bit o MP3.`
          : `No se pudo importar "${item.name}": ${raw}`;
        toast(msg);
      }
      item.arrayBuffer = null; // liberar memoria a medida que avanzamos
      done++;
      updateImportOverlay(done, loaded.length, '');
    }
  } finally {
    importInProgress = false;
  }
  // Si Esc canceló, el overlay ya se ocultó; si no, dejamos el estado "Listo"
  // un instante para que un import rápido no sea solo un parpadeo.
  if (!importAbort) {
    await new Promise(r => setTimeout(r, 350));
    hideImportOverlay({ notify: true });
  }
  // Conservamos lo que SÍ se importó (incluso tras un abort) y lo guardamos.
  refreshTransport();
  // La consola ya está visible y con layout: repinta los faders por si alguno
  // se creó sin alto (import en lote) y se quedó sin el relleno amarillo.
  requestAnimationFrame(repaintAllFaders);
  scheduleSave();
}

// Progreso de importación (y exportación) en un aviso flotante arriba a la derecha que NO
// bloquea la app: mientras importa se puede pasar a Pads o Aprender y seguir usándolos.
// Al terminar sale un aviso «Importación lista» con «Ver en Stems» si estás en otra pestaña.
const IMP = { verb: 'Importando', total: 0, done: 0, active: false, hiddenWork: false };
const inStems = () => document.body.dataset.workspace === 'stems';
// ¿Hay una importación/exportación en curso? Las demás esperan (no se pisan las pistas).
function importBusy() {
  if (!IMP.active) return false;
  showToast(`Espera a que termine: ${IMP.verb.toLowerCase()} ${IMP.done} de ${IMP.total}…`, 'info');
  return true;
}
function showImportOverlay(total, { verb = 'Importando' } = {}) {
  let overlay = document.getElementById('stems-import-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'stems-import-overlay';
    overlay.className = 'stems-import-pill';
    overlay.setAttribute('role', 'status');
    overlay.innerHTML = `
      <div class="stems-import-pill-head">
        <span class="stems-import-pill-spin" aria-hidden="true"></span>
        <div class="stems-import-pill-text">
          <b id="stems-import-title">Importando…</b>
          <span id="stems-import-stage"></span>
        </div>
        <button type="button" class="stems-import-cancel" id="stems-import-cancel" title="Cancelar">Cancelar</button>
      </div>
      <div class="stems-import-pill-bar"><div class="stems-export-fill" id="stems-import-fill"></div></div>
    `;
    overlay.querySelector('#stems-import-cancel').addEventListener('click', () => cancelImport());
    document.body.appendChild(overlay);
  }
  Object.assign(IMP, { verb, total, done: 0, active: true, hiddenWork: IMP.hiddenWork || !inStems() });
  overlay.hidden = false;
  requestAnimationFrame(() => overlay.classList.add('is-in'));
  updateImportOverlay(0, total, '');
}
function updateImportOverlay(done, total, name) {
  const fill = document.getElementById('stems-import-fill');
  const stage = document.getElementById('stems-import-stage');
  const title = document.getElementById('stems-import-title');
  if (!fill) return;
  IMP.done = done; IMP.total = total;
  if (!inStems()) IMP.hiddenWork = true;   // pistas creadas con Stems oculto: se repintan al volver
  fill.style.width = `${total > 0 ? (done / total) * 100 : 0}%`;
  if (title) title.textContent = total > 1
    ? `${IMP.verb} ${Math.min(total, done + (name ? 1 : 0))} de ${total}…`
    : `${IMP.verb}…`;
  if (stage) stage.textContent = name || (done === total ? 'Listo' : 'Decodificando audio…');
  paintTabProgress();
}
// Fuera de Stems el aviso no se ve (taparía controles de Pads): el progreso va en la
// pestaña «Stems» de la cabecera, como una insignia «4/8». Un clic en ella vuelve a Stems.
function paintTabProgress() {
  const tab = document.querySelector('.ws-tab[data-workspace="stems"]');
  if (!tab) return;
  let b = tab.querySelector('.ws-tab-progress');
  if (!IMP.active) { b?.remove(); tab.removeAttribute('data-importing'); return; }
  if (!b) { b = document.createElement('span'); b.className = 'ws-tab-progress'; b.setAttribute('aria-hidden', 'true'); tab.appendChild(b); }
  tab.setAttribute('data-importing', '');
  b.textContent = IMP.total > 1 ? `${Math.min(IMP.total, IMP.done + 1)}/${IMP.total}` : '…';
  b.style.setProperty('--p', `${IMP.total ? Math.round((IMP.done / IMP.total) * 100) : 0}%`);
  tab.title = `${IMP.verb} ${Math.min(IMP.total, IMP.done + 1)} de ${IMP.total} en Stems…`;
}
// notify: aviso de «lista» al terminar (no al cancelar ni en exportaciones, que tienen el suyo).
function hideImportOverlay({ notify = false } = {}) {
  const overlay = document.getElementById('stems-import-overlay');
  const was = IMP.active; IMP.active = false;
  if (overlay) { overlay.classList.remove('is-in'); overlay.hidden = true; }
  paintTabProgress();
  const tab = document.querySelector('.ws-tab[data-workspace="stems"]');
  if (tab) tab.title = 'Workspace Stems (Tab)';
  if (!was || !notify || !IMP.done) return;
  const n = IMP.done, what = n === 1 ? '1 pista' : `${n} pistas`;
  if (inStems()) showToast(`Importación lista: ${what}`, 'success');
  else showToast(`Importación lista: ${what} en Stems`, 'success', {
    ttl: 12000,
    action: { label: 'Ver en Stems', onClick: () => document.querySelector('.ws-tab[data-workspace="stems"]')?.click() },
  });
}
// Al volver a Stems tras importar con la pestaña oculta: las pistas se crearon sin medidas
// (ondas, faders y marcadores en blanco) → se repinta todo una vez.
window.addEventListener('livepads:workspace', (e) => {
  if (e.detail !== 'stems' || !IMP.hiddenWork || IMP.active) return;
  IMP.hiddenWork = false;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    try { refreshTimelineWidth(); } catch (_) {}
    try { redrawAllWaveforms(); } catch (_) {}
    try { redrawMarkers(); } catch (_) {}
    try { repaintAllFaders(); } catch (_) {}
    try { refreshTransport(); } catch (_) {}
  }));
});

// Overlay de "Cargando proyecto…" al reabrir/refrescar con un proyecto guardado.
// Mismo shell visual que el de importar, con su propio texto y progreso por pista.
function showRestoreOverlay(total) {
  let overlay = document.getElementById('stems-restore-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'stems-restore-overlay';
    overlay.className = 'stems-export-overlay';
    overlay.innerHTML = `
      <div class="stems-export-panel">
        <div class="stems-spinner" aria-hidden="true"></div>
        <h3>Cargando proyecto…</h3>
        <p id="stems-restore-stage" class="stems-export-stage">Preparando pistas</p>
        <div class="stems-export-bar"><div class="stems-export-fill" id="stems-restore-fill"></div></div>
      </div>
    `;
    document.body.appendChild(overlay);
  }
  overlay.hidden = false;
  updateRestoreOverlay(0, total);
}
function updateRestoreOverlay(done, total) {
  const fill = document.getElementById('stems-restore-fill');
  const stage = document.getElementById('stems-restore-stage');
  if (!fill) return;
  fill.style.width = `${total > 0 ? (done / total) * 100 : 0}%`;
  if (stage) stage.textContent = total > 0
    ? (done >= total ? 'Listo' : `Cargando pistas… ${done}/${total}`)
    : 'Cargando…';
}
function hideRestoreOverlay() {
  const overlay = document.getElementById('stems-restore-overlay');
  if (overlay) overlay.hidden = true;
}

function appendTrackRow(id, savedPath) {
  const track = engine.getTracks().find(t => t.id === id);
  if (!track) return;

  const empty = document.getElementById('stems-empty');
  if (empty) empty.hidden = true;
  // Marca el shell como "con pistas" para que el CSS (a) muestre la consola
  // y (b) deje la timeline scrollable. Cuando está vacío, ambos colapsan.
  document.getElementById('workspace-stems')?.classList.add('has-tracks');

  // Si hay un pitch master activo, la pista recién añadida debe quedar al
  // mismo tono que las demás. Se hace en background para no bloquear la
  // adición; el usuario verá el toast de "Procesando…".
  if (currentStemsPitch !== 0 && track.kind !== 'click' && track.kind !== 'guide') {
    const buf = engine.getTrackBuffer(id);
    if (buf) {
      originalBuffers.set(id, buf);
      (async () => {
        try {
          const { pitchShiftBuffer } = await import('./harmonyShifter.js');
          const shifted = await pitchShiftBuffer(buf, currentStemsPitch);
          engine.replaceTrackBuffer(id, shifted);
          peaksCache.delete(id);
          drawTrackWaveform(id);
        } catch (e) { console.warn('Auto-shift on new track failed:', e); }
      })();
    }
  }

  // A row is the unit: sticky strip on the left + waveform lane on the right.
  const rows = document.getElementById('stems-rows');
  const row = document.createElement('div');
  row.className = `stems-row stems-row--${track.kind}`;
  row.dataset.trackId = id;
  if (savedPath) row.dataset.path = savedPath;
  if (isCloudPath(savedPath)) { row.classList.add('is-cloud'); row.title = 'Pista desde la nube: no ocupa espacio en este equipo (necesita internet al abrir el proyecto). Clic derecho → «Guardar en este equipo».'; }
  row.innerHTML = buildRowHtml(track);
  rows.appendChild(row);

  const strip = row.querySelector('.stems-row-strip');
  const lane  = row.querySelector('.stems-row-lane');
  const canvas = row.querySelector('.stems-row-canvas');

  // Mirror the track as a vertical-fader strip inside the bottom console.
  const console = appendConsoleStrip(track);

  trackRows.set(id, { row, strip, lane, canvas, console });

  wireStrip(row, id);
  wireConsoleStrip(console, id);
  wireLaneDrag(lane, id);
  drawTrackWaveform(id);
  refreshTimelineWidth();
}

// Drag the waveform left/right to shift this track on the timeline (to
// align a click, a guide, or an offset stem to the rest). A small move is
// treated as a seek-click (handled by wireSeekClicks); only a real drag
// changes the offset, and we then swallow the trailing click.
function wireLaneDrag(lane, id) {
  const DRAG_THRESHOLD = 4; // px before it counts as a drag, not a click
  lane.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('input, select, button')) return;
    const startX = e.clientX;
    // Pista cortada en fragmentos: se arrastra SOLO el fragmento bajo el mouse.
    const atSec = (e.clientX - lane.getBoundingClientRect().left) / PX_PER_SEC;
    if (engine.getClipCount(id) > 1) {
      const clipId = engine.clipAt(id, atSec);
      setSelectedClip(clipId ? { trackId: id, clipId } : null);
      if (clipId) { wireClipDrag(lane, id, clipId, e); return; }
      return;
    }
    if (selectedClip) setSelectedClip(null);
    // Grupo: si la pista arrastrada está en la multi-selección, se mueven TODAS
    // las seleccionadas con el MISMO delta (preservando la sincronía relativa),
    // para reubicar varias pistas de una tras un corte, sin arrastrar una a una.
    const group = (selectedTrackIds.has(id) && selectedTrackIds.size > 1)
      ? [...selectedTrackIds].filter(g => trackRows.has(g))
      : [id];
    const starts = new Map(group.map(g => [g, engine.getTrackOffset(g)]));
    const minStart = Math.min(...starts.values());
    let dragging = false;

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      if (!dragging && Math.abs(dx) < DRAG_THRESHOLD) return;
      dragging = true;
      // Delta a partir de la pista arrastrada (con snap al beat si está activo).
      let refNew = starts.get(id) + dx / PX_PER_SEC;
      { const u = ev.altKey ? 0 : snapUnitSec(); if (u > 0) refNew = Math.round(refNew / u) * u; }
      let delta = refNew - starts.get(id);
      if (minStart + delta < 0) delta = -minStart; // que ninguna quede negativa
      for (const g of group) {
        const row = trackRows.get(g);
        if (!row) continue;
        row.lane.classList.add('is-shifting');
        const off = Math.max(0, starts.get(g) + delta);
        row.canvas.style.transform = `translateX(${off * PX_PER_SEC}px)`;
        const dpx = (off - starts.get(g)) * PX_PER_SEC;
        for (const el of (row.clipEls || new Map()).values()) { el.wave.style.transform = el.box.style.transform = `translateX(${dpx}px)`; }
        row.lane.dataset.pendingOffset = String(off);
      }
    };
    const onUp = () => {
      lane.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      for (const g of group) {
        const r = trackRows.get(g);
        r?.lane.classList.remove('is-shifting');
        for (const el of (r?.clipEls || new Map()).values()) { el.wave.style.transform = el.box.style.transform = ''; }
      }
      if (!dragging) return;
      const news = new Map();
      let changed = false;
      for (const g of group) {
        const row = trackRows.get(g);
        const nv = parseFloat((row && row.lane.dataset.pendingOffset) ?? String(starts.get(g)));
        if (row) delete row.lane.dataset.pendingOffset;
        news.set(g, nv);
        if (Math.abs(nv - starts.get(g)) > 1e-4) changed = true;
      }
      if (!changed) return;
      for (const g of group) applyTrackOffset(g, news.get(g));
      pushHistory(group.length > 1 ? 'Mover pistas' : 'Alinear pista',
        () => { for (const g of group) applyTrackOffset(g, starts.get(g)); scheduleSave(); },
        () => { for (const g of group) applyTrackOffset(g, news.get(g)); scheduleSave(); }
      );
      scheduleSave();
      // Swallow the click that fires right after a drag so it doesn't seek.
      lane.addEventListener('click', (ce) => { ce.stopImmediatePropagation(); ce.preventDefault(); }, { capture: true, once: true });
    };
    lane.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });
}

// Arrastra un fragmento dentro de su pista (imán a la rejilla y a los bordes de
// los otros fragmentos; Alt = libre). Un clic sin arrastre solo lo selecciona.
function wireClipDrag(lane, id, clipId, e) {
  const DRAG_THRESHOLD = 4;
  const startX = e.clientX;
  const c0 = engine.getClips(id).find(k => k.id === clipId);
  const el = trackRows.get(id)?.clipEls?.get(clipId);
  if (!c0 || !el) return;
  const before = clipsSnapshot(id);
  let dragging = false, pending = c0.startSec;
  const onMove = (ev) => {
    const dx = ev.clientX - startX;
    if (!dragging && Math.abs(dx) < DRAG_THRESHOLD) return;
    dragging = true;
    lane.classList.add('is-shifting');
    let start = c0.startSec + dx / PX_PER_SEC;
    if (!ev.altKey) {
      // Primero los bordes de los otros fragmentos (por el inicio o por el
      // final, el más cercano); si no hay ninguno cerca, la rejilla del imán.
      const len = c0.endSec - c0.startSec;
      const a = edgeSnap(start, id, clipId), b = edgeSnap(start + len, id, clipId);
      if (a != null || b != null) {
        const da = a != null ? Math.abs(a - start) : Infinity;
        const db = b != null ? Math.abs(b - len - start) : Infinity;
        start = da <= db ? a : b - len;
      } else start = snapTimeIfEnabled(start);
    }
    pending = Math.max(0, start);
    const dpx = (pending - c0.startSec) * PX_PER_SEC;
    el.wave.style.transform = el.box.style.transform = `translateX(${dpx}px)`;
  };
  const onUp = () => {
    lane.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    lane.classList.remove('is-shifting');
    el.wave.style.transform = el.box.style.transform = '';
    if (!dragging) return;
    engine.moveClip(id, clipId, pending);
    afterClipEdit(id);
    pushClipsHistory('Mover fragmento', id, before);
    lane.addEventListener('click', (ce) => { ce.stopImmediatePropagation(); ce.preventDefault(); }, { capture: true, once: true });
  };
  lane.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

// ── Mover con las flechas ─────────────────────────────────────────
// Cada pulsación mueve al momento; las pulsaciones seguidas (< 0,7 s entre una
// y otra) cuentan como UN solo paso del historial, así Ctrl+Z las deshace juntas.
let nudgeSession = null;   // { key, label, undo, redoOf, timer }
function flushNudge() {
  if (!nudgeSession) return;
  clearTimeout(nudgeSession.timer);
  const ns = nudgeSession;
  nudgeSession = null;
  const redo = ns.capture();
  if (!ns.changed(redo)) return;
  pushHistory(ns.label, () => ns.restore(ns.before), () => ns.restore(redo));
  scheduleSave();
}
function showNudgeTip(id, clipId, text) {
  const els = trackRows.get(id)?.clipEls;
  if (!els) return;
  const el = clipId ? els.get(clipId) : els.values().next().value;
  if (!el?.tip) return;
  el.tip.textContent = text;
  el.tip.classList.add('is-nudge');
  el.tip.hidden = false;
  clearTimeout(el.tipTimer);
  el.tipTimer = setTimeout(() => { el.tip.hidden = true; el.tip.classList.remove('is-nudge'); }, 1100);
}
const fmtNudge = (sec) => `${sec >= 0 ? '+' : '−'}${Math.abs(sec * 1000) >= 1000 ? Math.abs(sec).toFixed(3) + ' s' : Math.round(Math.abs(sec) * 1000) + ' ms'}`;
// Devuelve true si había algo que mover.
function nudgeSelection(delta) {
  // 1) Fragmento elegido (pista cortada): se mueve solo ese fragmento.
  if (selectedClip && trackRows.has(selectedClip.trackId) && engine.getClipCount(selectedClip.trackId) > 1) {
    const { trackId: id, clipId } = selectedClip;
    const c = engine.getClips(id).find(k => k.id === clipId);
    if (!c) return false;
    const key = `clip:${id}:${clipId}`;
    if (!nudgeSession || nudgeSession.key !== key) {
      flushNudge();
      const before = clipsSnapshot(id);
      nudgeSession = {
        key, label: 'Mover fragmento', before, total: 0,
        capture: () => clipsSnapshot(id),
        changed: (after) => JSON.stringify(after) !== JSON.stringify(before),
        restore: (snap) => restoreClips(id, snap),
      };
    }
    const target = Math.max(0, c.startSec + delta);
    nudgeSession.total += target - c.startSec;
    engine.moveClip(id, clipId, target);
    afterClipEdit(id);
    showNudgeTip(id, clipId, `${fmtNudge(nudgeSession.total)} · ${formatTimecode(target)}`);
  } else {
    // 2) Pista(s) enfocada(s) o seleccionada(s): se mueven enteras, juntas.
    const ids = targetTrackIds().filter(id => trackRows.has(id));
    if (!ids.length) return false;
    const key = `tracks:${ids.slice().sort().join(',')}`;
    if (!nudgeSession || nudgeSession.key !== key) {
      flushNudge();
      const before = new Map(ids.map(id => [id, engine.getTrackOffset(id)]));
      nudgeSession = {
        key, label: ids.length > 1 ? 'Mover pistas' : 'Mover pista', before, total: 0,
        capture: () => new Map(ids.map(id => [id, engine.getTrackOffset(id)])),
        changed: (after) => ids.some(id => Math.abs(after.get(id) - before.get(id)) > 1e-6),
        restore: (snap) => { for (const id of ids) if (trackRows.has(id)) applyTrackOffset(id, snap.get(id)); scheduleSave(); },
      };
    }
    // Que ninguna quede antes del 0 (se frena todo el grupo a la vez).
    const minOff = Math.min(...ids.map(id => engine.getTrackOffset(id)));
    const d = minOff + delta < 0 ? -minOff : delta;
    if (Math.abs(d) < 1e-9) return true;
    for (const id of ids) applyTrackOffset(id, engine.getTrackOffset(id) + d);
    nudgeSession.total += d;
    const first = engine.getClips(ids[0])[0];
    showNudgeTip(ids[0], null, `${fmtNudge(nudgeSession.total)}${first ? ` · empieza en ${formatTimecode(first.startSec)}` : ''}`);
  }
  clearTimeout(nudgeSession.timer);
  nudgeSession.timer = setTimeout(flushNudge, 700);
  return true;
}

function applyTrackOffset(id, sec) {
  engine.setTrackOffset(id, sec);
  drawTrackWaveform(id);
  refreshTimelineWidth();
  refreshTotalTime();
}

function appendConsoleStrip(track) {
  const host = document.getElementById('stems-console-strips');
  if (!host) return null;
  const strip = document.createElement('div');
  strip.className = `stems-console-strip stems-console-strip--${track.kind}`;
  strip.dataset.trackId = track.id;
  // Identidad de color: el canal lleva el color de su pista (barra superior
  // vía CSS var) para ubicarlo de un vistazo en la consola.
  if (track.color) strip.style.setProperty('--track-color', track.color);
  strip.innerHTML = buildConsoleStripHtml(track);
  host.appendChild(strip);
  return strip;
}

// Etiqueta legible del tipo de pista. Usada en row, strip y console por
// igual; antes el ternario vivía duplicado en cada builder.
function kindLabelFor(track) {
  return STEM_KIND_BADGE[track.kind] || 'Audio';
}

function buildConsoleStripHtml(track) {
  const kindLabel = kindLabelFor(track);
  const volPct = Math.round(track.volume * 100);
  return `
    <header class="stems-console-strip-head" draggable="true" data-drag-strip title="Arrastra para reordenar">
      <span class="stems-console-strip-kind">${kindLabel}</span>
      <span class="stems-console-strip-name" title="${escapeAttr(track.name)}">${escapeHtml(track.name)}</span>
    </header>
    <div class="stems-console-pan-row">
      <span class="stems-console-pan-label">Pan</span>
      <input type="range" min="-100" max="100" value="${Math.round(track.pan * 100)}"
             class="stems-pan-slider stems-console-pan" data-action="pan" aria-label="Pan">
      <span class="stems-console-pan-readout">${panLabel(track.pan)}</span>
    </div>
    <div class="stems-console-ms-row">
      <button class="stems-ms stems-ms--mute ${track.muted ? 'is-on' : ''}" data-action="mute" title="Silenciar">M</button>
      <button class="stems-ms stems-ms--solo ${track.soloed ? 'is-on' : ''}" data-action="solo" title="Solo">S</button>
    </div>
    <div class="stems-cfader-row">
      <div class="stems-cfader" data-action="vol" role="slider"
           aria-label="Volumen" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${volPct}"
           tabindex="0" data-value="${volPct}">
        <div class="stems-cfader-track" aria-hidden="true"></div>
        <div class="stems-cfader-fill" aria-hidden="true"></div>
        <div class="stems-cfader-handle" aria-hidden="true"></div>
      </div>
      <div class="stems-cmeter" aria-hidden="true"><div class="stems-cmeter-fill"></div></div>
    </div>
    <span class="stems-console-strip-readout">${volPct}</span>
  `;
}

// Custom vertical fader — pointer-driven, so it works reliably across
// Chromium versions (native vertical <input type=range> rendering is
// inconsistent and was ignoring drags). value is 0..100.
const FADER_PAD = 8;     // top/bottom inset matching CSS
const FADER_HANDLE = 18; // handle height

function paintFader(faderEl, v, _tries = 0) {
  const h = faderEl.clientHeight;
  if (h === 0) {
    // Layout aún no listo (típico al importar varios stems de golpe: el rAF
    // corre mientras el overlay cubre la consola y la tira no tiene alto).
    // Reintenta unos frames en vez de abandonar, si no el relleno amarillo
    // nunca se pinta aunque el valor (data-value) sí quede en 85.
    if (_tries < 60) requestAnimationFrame(() => paintFader(faderEl, v, _tries + 1));
    return;
  }
  const travel = h - FADER_PAD * 2 - FADER_HANDLE;
  const handle = faderEl.querySelector('.stems-cfader-handle');
  const fill = faderEl.querySelector('.stems-cfader-fill');
  const handleBottom = FADER_PAD + (v / 100) * travel;
  if (handle) handle.style.bottom = `${handleBottom}px`;
  if (fill) fill.style.height = `${(handleBottom - FADER_PAD) + FADER_HANDLE / 2}px`;
  faderEl.dataset.value = v;
  faderEl.setAttribute('aria-valuenow', v);
}

// Repinta TODOS los faders de la consola desde su data-value. Se llama cuando
// el layout pudo no estar listo al crearlos (import en lote) o al volver a
// mostrarse la consola (expandir), para que el relleno amarillo quede correcto.
function repaintAllFaders() {
  document.querySelectorAll('#stems-console-strips .stems-cfader').forEach((faderEl) => {
    const v = parseInt(faderEl.dataset.value, 10);
    if (!Number.isNaN(v)) paintFader(faderEl, v);
  });
}

// `rect` viene cacheado desde pointerdown: leer getBoundingClientRect en cada
// pointermove (60-120 Hz) forzaba un layout read por evento durante el drag.
function faderValueFromPointer(faderEl, clientY, rect) {
  if (!rect) rect = faderEl.getBoundingClientRect();
  const h = rect.height;
  const travel = h - FADER_PAD * 2 - FADER_HANDLE;
  const y = clientY - rect.top;
  let pos = (y - FADER_PAD - FADER_HANDLE / 2) / travel; // 0 top → 1 bottom
  pos = Math.max(0, Math.min(1, pos));
  return Math.round((1 - pos) * 100); // top = 100
}

// Wires the pointer interaction. onInput fires live during drag, onCommit
// once at release (for history). Returns a paint(v) callback.
function wireVerticalFader(faderEl, { onInput, onCommit }) {
  let dragging = false;
  let startValue = parseInt(faderEl.dataset.value, 10);
  let dragRect = null;

  const apply = (v) => { paintFader(faderEl, v); onInput?.(v); };

  faderEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    dragging = true;
    startValue = parseInt(faderEl.dataset.value, 10);
    dragRect = faderEl.getBoundingClientRect();
    faderEl.setPointerCapture(e.pointerId);
    apply(faderValueFromPointer(faderEl, e.clientY, dragRect));
  });
  faderEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    apply(faderValueFromPointer(faderEl, e.clientY, dragRect));
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    const finalV = parseInt(faderEl.dataset.value, 10);
    if (finalV !== startValue) onCommit?.(startValue, finalV);
  };
  faderEl.addEventListener('pointerup', end);
  faderEl.addEventListener('pointercancel', end);
  // Keyboard: arrows nudge ±1, PageUp/Down ±10.
  faderEl.addEventListener('keydown', (e) => {
    let v = parseInt(faderEl.dataset.value, 10);
    const before = v;
    if (e.key === 'ArrowUp')        v = Math.min(100, v + 1);
    else if (e.key === 'ArrowDown') v = Math.max(0, v - 1);
    else if (e.key === 'PageUp')    v = Math.min(100, v + 10);
    else if (e.key === 'PageDown')  v = Math.max(0, v - 10);
    else return;
    e.preventDefault();
    apply(v);
    if (v !== before) onCommit?.(before, v);
  });
}

// Console strip mirrors the row strip — changes here propagate back so
// both UIs stay in lockstep.
// Resalta la pista del timeline que corresponde a un strip de la consola y la
// trae al tope del área de arrastre, para que el usuario vea de inmediato qué
// pista está tocando en la consola. Capa propia (.is-located) — independiente
// de la multi-selección (.is-selected) de Ctrl+clic.
function locateTrackRow(id, { scroll = true } = {}) {
  const entry = trackRows.get(id);
  if (!entry || !entry.row) return;
  document.querySelectorAll('#stems-rows .stems-row.is-located')
    .forEach(r => r.classList.remove('is-located'));
  document.querySelectorAll('#stems-console-strips .stems-console-strip.is-located')
    .forEach(s => s.classList.remove('is-located'));
  entry.row.classList.add('is-located');
  if (entry.console) entry.console.classList.add('is-located');
  // Desde la consola (scroll:true) traemos la fila al tope para ubicarla. Desde
  // un clic en el propio timeline (scroll:false) NO scrolleamos: la fila ya está
  // a la vista y saltarla sería molesto. Durante la reproducción tampoco se sube
  // al tope (el auto-follow reescribe scrollLeft y producía un pestañeo).
  let playing = false;
  try { playing = engine.isCurrentlyPlaying(); } catch (_) {}
  if (scroll && !playing) entry.row.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

// Iconos del menú contextual del strip (los mismos que las acciones de la fila).
const ICON_MENU_PR   = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v9M15 4v9M7.5 4v6M12 4v6M16.5 4v6"/></svg>';
const ICON_MENU_SEP  = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>';
const ICON_MENU_HARM = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
const ICON_MENU_EXP  = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
const ICON_MENU_CUT  = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>';
const ICON_MENU_SPLIT= '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><line x1="12" y1="3" x2="12" y2="21"/><rect x="3" y="8" width="6" height="8" rx="1"/><rect x="15" y="8" width="6" height="8" rx="1"/></svg>';
const ICON_MENU_COPY = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
const ICON_MENU_PASTE= '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>';
const ICON_MENU_NORM = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" width="14" height="14"><line x1="4" y1="20" x2="4" y2="12"/><line x1="9" y1="20" x2="9" y2="4"/><line x1="14" y1="20" x2="14" y2="9"/><line x1="19" y1="20" x2="19" y2="14"/></svg>';
const ICON_MENU_RENAME = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
const ICON_MENU_COLOR = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125 0-.927.746-1.688 1.688-1.688H16c3.314 0 6-2.686 6-6 0-4.971-4.5-8.563-10-8.563z"/></svg>';

// Menú contextual (clic derecho) de un strip de la consola: ofrece las mismas
// acciones que la fila de la pista (separar, armónica, exportar, eliminar, o
// editar notas si es MIDI), en el dropdown discreto de las tarjetas. Cada item
// dispara el botón real de la fila para reusar toda su lógica (confirmaciones,
// re-bounce, etc.).
// Acciones de una pista — MISMA lista para el menú de la consola y el del
// timeline (clic derecho), así son idénticos en opciones y estilo.
function buildTrackMenuItems(id) {
  const entry = trackRows.get(id);
  if (!entry || !entry.row) return [];
  const row = entry.row;
  const btn = (a) => row.querySelector(`[data-action="${a}"]`);
  const track = engine.getTracks().find(t => t.id === id);
  const items = [];
  // Edición en el cursor (solo pistas de audio).
  if (isEditableAudio(track)) {
    items.push({ icon: ICON_MENU_SPLIT, label: 'Dividir en el cursor (Ctrl+E)', onSelect: () => splitSelectedAtPlayhead() });
    items.push({ icon: ICON_MENU_CUT,   label: 'Recortar inicio (Ctrl+X)',      onSelect: () => cutSelectedAtPlayhead() });
    items.push({ icon: ICON_MENU_COPY,  label: 'Copiar pista (Ctrl+C)',         onSelect: () => copySelectedTracks() });
    items.push({ icon: ICON_MENU_NORM,  label: 'Normalizar pista',              onSelect: () => normalizeSelectedTracks() });
  }
  if (stemsClipboard.length) {
    items.push({ icon: ICON_MENU_PASTE, label: 'Pegar en el cursor (Ctrl+V)', onSelect: () => pasteTracks() });
  }
  if (btn('piano-roll')) items.push({ icon: ICON_MENU_PR,   label: 'Editar notas (piano roll)', onSelect: () => btn('piano-roll').click() });
  if (btn('separate'))   items.push({ icon: ICON_MENU_SEP,  label: 'Separar voz e instrumental', onSelect: () => btn('separate')?.click() });
  if (btn('harmony'))    items.push({ icon: ICON_MENU_HARM, label: 'Referencia armónica',        onSelect: () => btn('harmony')?.click() });
  if (isEditableAudio(track)) items.push({ icon: ICON_MENU_HARM, label: 'Estudio de voces: melodía, 2.ª y 3.ª voz…', onSelect: () => {
    const buf = engine.getTrackBuffer(id);
    if (!buf) return;
    import('../voices/voiceStudio.js').then((m) => m.openVoiceStudio(null, { buffer: buf, isVocal: track.kind === 'vocals' || /voz|vocal/i.test(track.name || ''), label: track.name || 'Pista' }));
  } });
  if (btn('export'))     items.push({ icon: ICON_MENU_EXP,  label: 'Exportar pista a MP3',        onSelect: () => btn('export')?.click() });
  // Carpeta (grupo) de la pista: los grupos propios que ya hay, uno nuevo o ninguno.
  {
    const own = trackGroup.get(id);
    const setGroup = (g) => { const before = trackGroup.get(id) || null; const apply = (v) => { if (v) trackGroup.set(id, v); else trackGroup.delete(id); refreshQuickMix(); scheduleSave(); }; apply(g); pushHistory('Cambiar de grupo', () => apply(before), () => apply(g)); };
    const custom = [...new Map([...trackGroup.values()].map((g) => [g.key, g])).values()];
    const chips = custom.slice(0, 5).map((g) => ({ label: g.label, on: !!own && own.key === g.key, onSelect: () => setGroup(g) }));
    chips.push({ label: 'Nuevo…', on: false, onSelect: () => showDialog('Nuevo grupo de pistas', 'Coros, Guitarras, Teclados…', (name) => { const n = String(name || '').trim().slice(0, 24); if (!n) return; const key = 'c:' + n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-'); setGroup({ key, label: n }); }) });
    if (own) chips.push({ label: 'Sin grupo', on: false, onSelect: () => setGroup(null) });
    items.push({ chips, label: 'Grupo' });
  }
  items.push({ icon: ICON_MENU_RENAME, label: 'Renombrar pista', onSelect: () => { const inp = row.querySelector('.stems-row-name'); if (inp) { inp.focus(); inp.select(); } } });
  items.push({ icon: ICON_MENU_COLOR,  label: 'Cambiar color…',  onSelect: () => btn('color')?.click() });
  if (isCloudPath(row.dataset.path)) items.push({ icon: ICON_MENU_EXP, label: 'Guardar en este equipo (sin internet)', onSelect: () => keepCloudTrackLocal(id) });
  if (btn('remove'))     items.push({ icon: SVG_TRASH,      label: 'Eliminar pista', danger: true, onSelect: () => btn('remove').click() });
  return items;
}

function openStripContextMenu(anchorEl, id) {
  const entry = trackRows.get(id);
  if (!entry || !entry.row) return;
  locateTrackRow(id, { scroll: false });
  // (locate sin scroll: un scrollIntoView dispara eventos de scroll que cerrarían
  //  el menú recién abierto → hacía falta un segundo clic.)
  const items = buildTrackMenuItems(id);
  if (items.length) openCardMoreMenu(anchorEl, items);
}

function wireConsoleStrip(strip, id) {
  if (!strip) return;
  // Clic en cualquier parte del strip (en captura, para anteceder al fader)
  // localiza y resalta su pista en el timeline. En clic DERECHO no scrolleamos:
  // el scroll dispararía el cierre del menú contextual (ver openStripContextMenu).
  strip.addEventListener('pointerdown', (e) => locateTrackRow(id, { scroll: e.button !== 2 }), true);
  // Clic derecho → menú con las acciones de la pista (mismo dropdown discreto).
  strip.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    openStripContextMenu(strip, id);
  });
  const faderEl = strip.querySelector('.stems-cfader');
  const panInput = strip.querySelector('[data-action="pan"]');
  paintPanFill(panInput);

  // Paint the fader once layout settles (clientHeight needs a frame).
  requestAnimationFrame(() => paintFader(faderEl, parseInt(faderEl.dataset.value, 10)));

  wireVerticalFader(faderEl, {
    onInput: (v) => {
      engine.setTrackVolume(id, v / 100);
      const out = strip.querySelector('.stems-console-strip-readout');
      if (out) out.textContent = v;
      scheduleSave();
    },
    onCommit: (oldV, newV) => {
      pushHistory('Volumen',
        () => { engine.setTrackVolume(id, oldV / 100); syncConsoleStripVol(id, oldV); scheduleSave(); },
        () => { engine.setTrackVolume(id, newV / 100); syncConsoleStripVol(id, newV); scheduleSave(); }
      );
      refreshQuickMix();   // el deslizador del grupo sigue a la pista más alta
    }
  });
  // Pan: oninput aplica en vivo; el undo se registra al SOLTAR (change) o en el
  // doble-clic de reset, capturando el valor previo (no en cada pixel del drag).
  let panBefore = parseInt(panInput.value, 10);
  panInput.addEventListener('pointerdown', () => { panBefore = parseInt(panInput.value, 10); });
  panInput.oninput = (e) => {
    const v = parseInt(e.target.value, 10);
    engine.setTrackPan(id, v / 100);
    paintPanFill(e.target);
    const r = strip.querySelector('.stems-console-pan-readout');
    if (r) r.textContent = panLabel(v / 100);
    scheduleSave();
  };
  const commitPan = () => {
    const newV = parseInt(panInput.value, 10);
    if (newV === panBefore) return;
    const oldV = panBefore; panBefore = newV;
    pushHistory('Pan', () => applyTrackPan(id, oldV), () => applyTrackPan(id, newV));
  };
  panInput.addEventListener('change', commitPan);
  // Doble clic en el pan → centro (mismo gesto que los sliders de Pads), con undo.
  panInput.ondblclick = () => { applyTrackPan(id, 0); panInput.value = 0; paintPanFill(panInput); commitPan(); };

  const muteBtn = strip.querySelector('[data-action="mute"]');
  muteBtn.onclick = () => {
    const next = !muteBtn.classList.contains('is-on');
    applyTrackMute(id, next);
    pushHistory('Mute', () => applyTrackMute(id, !next), () => applyTrackMute(id, next));
  };

  const soloBtn = strip.querySelector('[data-action="solo"]');
  soloBtn.onclick = () => {
    const next = !soloBtn.classList.contains('is-on');
    applyTrackSolo(id, next);
    pushHistory('Solo', () => applyTrackSolo(id, !next), () => applyTrackSolo(id, next));
    scheduleSave();
  };
}

// ── Two-way sync helpers (row strip ↔ console strip) ──────────────
// Each pair updates the other UI's element without re-triggering its
// input handler, so we don't fire scheduleSave / engine setter twice.

function syncConsoleStripVol(id, v) {
  const c = trackRows.get(id)?.console; if (!c) return;
  const fader = c.querySelector('.stems-cfader');
  if (fader) paintFader(fader, v);
  const out = c.querySelector('.stems-console-strip-readout');
  if (out) out.textContent = v;
}
function syncConsoleStripPan(id, v) {
  const c = trackRows.get(id)?.console; if (!c) return;
  const slider = c.querySelector('[data-action="pan"]');
  if (slider) { slider.value = v; paintPanFill(slider); }
  const r = c.querySelector('.stems-console-pan-readout');
  if (r) r.textContent = panLabel(v / 100);
}
function syncConsoleStripMute(id, on) {
  const c = trackRows.get(id)?.console; if (!c) return;
  c.querySelector('[data-action="mute"]')?.classList.toggle('is-on', on);
}
function syncConsoleStripSolo(id, on) {
  const c = trackRows.get(id)?.console; if (!c) return;
  c.querySelector('[data-action="solo"]')?.classList.toggle('is-on', on);
}
function syncRowStripMute(id, on) {
  trackRows.get(id)?.row?.querySelector('[data-action="row-mute"]')?.classList.toggle('is-on', on);
}
function syncRowStripSolo(id, on) {
  trackRows.get(id)?.row?.querySelector('[data-action="row-solo"]')?.classList.toggle('is-on', on);
}
// Aplicadores canónicos (motor + AMBOS strips + feedback + guardado). Los usan
// los handlers de clic Y el undo/redo, así un Ctrl+Z restaura el estado completo.
function applyTrackMute(id, on) {
  engine.setTrackMuted(id, on);
  syncConsoleStripMute(id, on); syncRowStripMute(id, on);
  reflectSoloHighlights(); scheduleSave(); refreshQuickMix();
}
// ── Mezclas rápidas para practicar ──────────────────────────────────────────
// Agrupa las pistas por rol (voces, batería, bajo…) y ofrece, con un clic:
//   · "Quitar X": silencia ese grupo (toca todo menos lo tuyo).
//   · "Solo X":   deja únicamente ese grupo (estudia solo tu parte).
//   · "Todo":     restablece (sin mute, sin solo).
function quickMixGroups() {
  const groups = new Map();
  for (const t of engine.getTracks()) {
    const own = trackGroup.get(t.id);
    const role = t.kind && t.kind !== 'stem' ? t.kind : null;
    const key = own ? own.key : (role || `t:${t.id}`);
    const label = own ? own.label : role ? (STEM_KIND_BADGE[role] || role).toLowerCase() : (t.name || 'pista');
    if (!groups.has(key)) groups.set(key, { key, label, tracks: [] });
    groups.get(key).tracks.push(t);
  }
  return [...groups.values()];
}

// "Practicar": selector compacto en la celda de cabecera de las pistas (antes
// era una fila de chips que ocupaba una franja entera). Cada opción deja una
// mezcla EXACTA (Todo / Sin X / Solo X); si la mezcla se tocó a mano en la
// consola, el selector muestra "Mezcla propia".
function quickMixState(groups) {
  const allMuted = (g) => g.tracks.every(t => t.muted);
  const anyMuted = (g) => g.tracks.some(t => t.muted);
  const allSolo = (g) => g.tracks.every(t => t.soloed);
  const anySolo = (g) => g.tracks.some(t => t.soloed);
  if (!groups.some(anyMuted) && !groups.some(anySolo)) return 'reset';
  const soloed = groups.filter(anySolo);
  if (soloed.length === 1 && allSolo(soloed[0]) && !groups.some(anyMuted)) return `solo:${soloed[0].key}`;
  const muted = groups.filter(anyMuted);
  if (muted.length === 1 && allMuted(muted[0]) && !groups.some(anySolo)) return `mute:${muted[0].key}`;
  return 'custom';
}

// ── Grupos de pistas: un silencio y un volumen para todo el instrumento ─────
// Los grupos salen del rol de cada pista (el mismo que «Practicar»). Solo se
// muestran los que juntan 2 o más pistas. El deslizador marca la pista MÁS ALTA
// del grupo y, al moverlo, sube o baja todas a la vez guardando su equilibrio.
const groupMax = (g) => Math.round(Math.max(0, ...g.tracks.map((t) => t.volume || 0)) * 100);
function renderGroupBar(groups) {
  const bar = document.getElementById('stems-groups');
  if (!bar) return;
  const gs = groups.filter((g) => !g.key.startsWith('t:') && (g.tracks.length >= 2 || g.key.startsWith('c:')));
  applyFolds(gs);
  bar.hidden = gs.length === 0;
  if (!gs.length) { bar.innerHTML = ''; return; }
  // Mientras se arrastra un deslizador no se redibuja (se perdería el arrastre): solo se actualizan los estados.
  const dragging = bar.querySelector('.stems-grp-vol:active');
  const sig = gs.map((g) => `${g.key}:${g.tracks.length}:${foldedGroups.has(g.key) ? 1 : 0}`).join('|');
  if (dragging || bar.dataset.sig === sig) {
    for (const g of gs) {
      const el = bar.querySelector(`.stems-grp[data-grp="${CSS.escape(g.key)}"]`);
      if (!el) continue;
      const muted = g.tracks.every((t) => t.muted);
      const m = el.querySelector('.stems-grp-m');
      m.classList.toggle('is-on', muted); m.setAttribute('aria-pressed', String(muted));
      const solo = g.tracks.every((t) => t.soloed);
      const sb = el.querySelector('.stems-grp-s');
      if (sb) { sb.classList.toggle('is-on', solo); sb.setAttribute('aria-pressed', String(solo)); }
      const v = el.querySelector('.stems-grp-vol');
      if (v !== dragging) v.value = String(groupMax(g));
    }
    return;
  }
  bar.dataset.sig = sig;
  bar.innerHTML = gs.map((g) => {
    const muted = g.tracks.every((t) => t.muted);
    const solo = g.tracks.every((t) => t.soloed);
    const folded = foldedGroups.has(g.key);
    return `<div class="stems-grp${folded ? ' is-folded' : ''}" data-grp="${esc(g.key)}" style="--grp-c:${STEM_ROLE_COLORS[g.key] || 'var(--accent)'}">
      <button type="button" class="stems-grp-fold" data-grp-act="fold" aria-pressed="${folded}" title="${folded ? 'Mostrar' : 'Plegar'} las pistas de «${esc(g.label)}» en la línea de tiempo (siguen sonando)">${folded ? '▸' : '▾'}</button>
      <button type="button" class="stems-grp-m${muted ? ' is-on' : ''}" data-grp-act="mute" aria-pressed="${muted}" title="Silenciar todo el grupo «${esc(g.label)}» (${g.tracks.length} pistas)">M</button>
      <button type="button" class="stems-grp-s${solo ? ' is-on' : ''}" data-grp-act="solo" aria-pressed="${solo}" title="Escuchar solo el grupo «${esc(g.label)}»">S</button>
      <span class="stems-grp-name">${esc(g.label)} <i>${g.tracks.length}</i></span>
      <input type="range" class="stems-range stems-grp-vol" min="0" max="100" value="${groupMax(g)}" aria-label="Volumen del grupo ${esc(g.label)}" title="Volumen del grupo: sube o baja sus ${g.tracks.length} pistas a la vez, conservando el equilibrio entre ellas">
    </div>`;
  }).join('');
}
// Carpetas plegadas: sus pistas no ocupan sitio en la línea de tiempo (siguen sonando).
function applyFolds(gs) {
  const hidden = new Set();
  for (const g of gs) if (foldedGroups.has(g.key)) for (const t of g.tracks) hidden.add(t.id);
  for (const [id, e] of trackRows) for (const el of [e.row, e.strip, e.lane]) if (el && el.classList) el.classList.toggle('is-grp-folded', hidden.has(id));
}
function wireGroupBar() {
  const bar = document.getElementById('stems-groups');
  if (!bar || bar.dataset.wired) return;
  bar.dataset.wired = '1';
  const groupOf = (el) => quickMixGroups().find((g) => g.key === el.closest('.stems-grp')?.dataset.grp);
  bar.addEventListener('click', (e) => {
    const fold = e.target.closest('[data-grp-act="fold"]');
    if (fold) {
      const key = fold.closest('.stems-grp')?.dataset.grp;
      if (!key) return;
      if (foldedGroups.has(key)) foldedGroups.delete(key); else foldedGroups.add(key);
      refreshQuickMix(); scheduleSave();
      return;
    }
    const sbtn = e.target.closest('[data-grp-act="solo"]');
    if (sbtn) {
      const g = groupOf(sbtn);
      if (!g) return;
      const before = g.tracks.map((t) => [t.id, !!t.soloed]);
      const next = !g.tracks.every((t) => t.soloed);
      const apply = (list) => list.forEach(([id, on]) => applyTrackSolo(id, on));
      apply(before.map(([id]) => [id, next]));
      pushHistory(next ? 'Solo del grupo' : 'Quitar solo del grupo', () => apply(before), () => apply(before.map(([id]) => [id, next])));
      return;
    }
    const btn = e.target.closest('[data-grp-act="mute"]');
    if (!btn) return;
    const g = groupOf(btn);
    if (!g) return;
    const before = g.tracks.map((t) => [t.id, !!t.muted]);
    const next = !g.tracks.every((t) => t.muted);
    const apply = (list) => list.forEach(([id, on]) => applyTrackMute(id, on));
    apply(before.map(([id]) => [id, next]));
    pushHistory(next ? 'Silenciar grupo' : 'Activar grupo', () => apply(before), () => apply(before.map(([id]) => [id, next])));
  });
  // Volumen del grupo: al empezar a mover se toma una foto de los volúmenes; cada paso
  // reescala todos respecto a esa foto (así el equilibrio no se degrada al arrastrar).
  let drag = null;
  const setAll = (list) => list.forEach(([id, v]) => { engine.setTrackVolume(id, v); syncConsoleStripVol(id, Math.round(v * 100)); });
  bar.addEventListener('input', (e) => {
    const sl = e.target.closest('.stems-grp-vol');
    if (!sl) return;
    if (!drag || drag.el !== sl) {
      const g = groupOf(sl);
      if (!g) return;
      const base = g.tracks.map((t) => [t.id, t.volume || 0]);
      drag = { el: sl, base, max: Math.max(...base.map(([, v]) => v)) };
    }
    const target = Number(sl.value) / 100;
    // Si todo estaba a cero no hay equilibrio que guardar: todas al valor elegido.
    drag.now = drag.base.map(([id, v]) => [id, Math.max(0, Math.min(1, drag.max > 0 ? v * (target / drag.max) : target))]);
    setAll(drag.now);
  });
  bar.addEventListener('change', (e) => {
    if (!e.target.closest('.stems-grp-vol') || !drag || !drag.now) { drag = null; return; }
    const before = drag.base, after = drag.now;
    drag = null;
    pushHistory('Volumen del grupo', () => { setAll(before); scheduleSave(); refreshQuickMix(); }, () => { setAll(after); scheduleSave(); refreshQuickMix(); });
    scheduleSave();
  });
}

function refreshQuickMix() {
  const cell = document.querySelector('.stems-head-spacer');
  const groups = quickMixGroups();
  wireGroupBar();
  renderGroupBar(groups);
  if (!cell) return;
  let sel = cell.querySelector('#stems-practice');
  if (groups.length < 2) {
    if (sel) cell.innerHTML = '<span class="stems-head-spacer-label">Pistas</span>';
    return;
  }
  const state = quickMixState(groups);
  const opts = [
    `<option value="reset">Todo</option>`,
    ...groups.map(g => `<option value="mute:${esc(g.key)}">Sin ${esc(g.label)}</option>`),
    ...groups.map(g => `<option value="solo:${esc(g.key)}">Solo ${esc(g.label)}</option>`),
    state === 'custom' ? `<option value="custom" disabled>Mezcla propia</option>` : '',
  ].join('');
  if (!sel) {
    cell.innerHTML = `<label class="stems-practice" title="Practicar: escucha sin tu instrumento o solo una parte">
      <span class="stems-head-spacer-label">Practicar</span>
      <select id="stems-practice" class="stems-mini-select" aria-label="Practicar: elegir qué pistas suenan"></select>
    </label>`;
    sel = cell.querySelector('#stems-practice');
  }
  sel.innerHTML = opts;
  sel.value = state;
}

function wireQuickMix() {
  const cell = document.querySelector('.stems-head-spacer');
  if (!cell || cell.dataset.wired) return;
  cell.dataset.wired = '1';
  cell.addEventListener('change', (e) => {
    if (e.target.id !== 'stems-practice') return;
    // Las claves de grupo pueden llevar ":" (p. ej. "t:t1"): cortar solo en el primero.
    const v = e.target.value;
    const i = v.indexOf(':');
    const act = i < 0 ? v : v.slice(0, i);
    const key = i < 0 ? '' : v.slice(i + 1);
    const groups = quickMixGroups();
    const target = groups.find(g => g.key === key);
    for (const g of groups) {
      for (const t of g.tracks) {
        applyTrackMute(t.id, act === 'mute' && g === target);
        applyTrackSolo(t.id, act === 'solo' && g === target);
      }
    }
  });
}

function applyTrackSolo(id, on) {
  engine.setTrackSoloed(id, on);
  syncConsoleStripSolo(id, on); syncRowStripSolo(id, on);
  reflectSoloHighlights(); scheduleSave(); refreshQuickMix();
}
function applyTrackPan(id, v) {
  engine.setTrackPan(id, v / 100);
  syncConsoleStripPan(id, v);
  scheduleSave();
}

// ── Escenas de mezcla por sección (mixScenesCore.js) ─────────────────────
// Un marcador puede guardar la mezcla (marker.mix). Tocando, al pasar por él la
// mezcla cambia sola y se queda así hasta el siguiente marcador con escena.
const SCENES_PREF = 'livepads.stems.scenesAuto';
function scenesAuto() { try { return localStorage.getItem(SCENES_PREF) !== '0'; } catch (_) { return true; } }
let lastSceneId;   // undefined = mirar otra vez en el próximo avance
const trackNameOf = (id) => { const t = engine.getTracks().find((x) => String(x.id) === String(id)); return t ? t.name : null; };
function applyMixChanges(changes) {
  for (const c of changes) {
    if (c.v != null) { engine.setTrackVolume(c.id, c.v); syncConsoleStripVol(c.id, Math.round(c.v * 100)); }
    if (c.p != null) { engine.setTrackPan(c.id, c.p); syncConsoleStripPan(c.id, Math.round(c.p * 100)); }
    if (c.m != null) { engine.setTrackMuted(c.id, c.m); syncConsoleStripMute(c.id, c.m); syncRowStripMute(c.id, c.m); }
  }
  if (changes.length) { reflectSoloHighlights(); refreshQuickMix(); scheduleSave(); }
}
function followScenes(sec) {
  if (!engine.isCurrentlyPlaying() || !scenesAuto()) return;
  const m = sceneMarkerAt(markers, sec);
  const id = m ? m.id : null;
  if (id === lastSceneId) return;
  lastSceneId = id;
  if (m) applyMixChanges(sceneChanges(engine.getTracks(), m.mix));
}
function setMarkerScene(markerId, on) {
  const m = markers.find((x) => x.id === markerId);
  if (!m) return;
  const before = m.mix || null;
  const after = on ? captureScene(engine.getTracks()) : null;
  const set = (v) => { if (v) m.mix = v; else delete m.mix; lastSceneId = undefined; redrawMarkers(); scheduleSave(); };
  set(after);
  pushHistory(on ? 'Guardar escena de mezcla' : 'Quitar escena de mezcla', () => set(before), () => set(after));
  if (on) showToast(`«${m.label}»: ${sceneSummary(after, trackNameOf)}. Al tocar, la mezcla cambia sola al llegar aquí.`, 'success');
}

// ── Plantillas de mezcla (mixTemplates.js) ───────────────────────────────
function setTrackColorUi(id, c) {
  if (!c) return;
  engine.setTrackColor(id, c);
  const inp = trackRows.get(id)?.row?.querySelector('[data-action="color"]');
  if (inp) inp.value = c;
  trackRows.get(id)?.console?.style.setProperty('--track-color', c);
  drawTrackWaveform(id);
}
function setTrackOrderUi(order) {
  const rows = order.map((id) => trackRows.get(id)).filter(Boolean);
  if (!rows.length) return;
  const parent = rows[0].row.parentNode;
  const strips = document.getElementById('stems-console-strips');
  for (const r of rows) { parent.appendChild(r.row); if (strips && r.console) strips.appendChild(r.console); }
  engine.reorderTracks(order);
}
function mixState() {
  const t = engine.getTracks();
  return { scene: captureScene(t), colors: t.map((x) => [x.id, x.color]), order: t.map((x) => x.id) };
}
function setMixState(st) {
  applyMixChanges(sceneChanges(engine.getTracks(), st.scene));
  for (const [id, c] of st.colors) setTrackColorUi(id, c);
  setTrackOrderUi(st.order);
  scheduleSave();
}
function applyMixTemplate(tpl, { quiet = false } = {}) {
  const plan = applyTemplate(tpl, engine.getTracks());
  if (!plan.matched) { if (!quiet) showToast(`Ninguna pista de este proyecto coincide con «${tpl.name}».`, 'info'); return false; }
  const before = mixState();
  const after = { scene: { ...before.scene }, colors: before.colors.slice(), order: plan.order };
  for (const c of plan.changes) {
    after.scene[c.id] = { v: c.v, p: c.p, m: c.m };
    if (c.color) after.colors = after.colors.map(([id, col]) => [id, id === c.id ? c.color : col]);
  }
  setMixState(after);
  pushHistory('Aplicar plantilla de mezcla', () => setMixState(before), () => setMixState(after));
  showToast(`Plantilla «${tpl.name}»: ${plan.matched} de ${plan.total} pistas ajustadas${plan.matched < plan.total ? ' (las demás quedan como estaban)' : ''}.`, 'success');
  return true;
}

// ── Importar una sesión de REAPER (.rpp) ──────────────────────────────────
// Pistas con su posición, recorte, fades, volumen, paneo y silencio; marcadores y
// regiones; tempo y compás. Los audios los lee el proceso principal (rpp-*).
const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
function cueForLabel(label) {
  const l = norm(label);
  let best = null;
  for (const c of SECTION_CUES) { const k = norm(c.label); if ((l === k || l.startsWith(k + ' ')) && (!best || k.length > norm(best.label).length)) best = c; }
  return best;
}
async function importReaperSession() {
  const api = window.electronAPI;
  if (!api?.rppPick) { showToast('Esta versión no puede importar sesiones de REAPER.', 'error'); return; }
  let ses;
  try { ses = await api.rppPick(); } catch (e) { showToast('No se pudo abrir la sesión: ' + ((e && e.message) || e), 'error'); return; }
  if (!ses) return;
  let parsed, list;
  try { parsed = parseRpp(ses.text); list = rppStemTracks(parsed); } catch (e) { api.rppClose?.(); showToast(String((e && e.message) || e), 'error'); return; }
  const ok = new Set(ses.files.filter((f) => f.ok).map((f) => f.ref));
  const usable = list.filter((t) => ok.has(t.file));
  if (!usable.length) { api.rppClose?.(); showToast(`«${ses.name}»: no se encontró ningún audio de la sesión (ni junto al .rpp ni en Audio/ o Media/).`, 'error'); return; }
  if (importBusy()) { api.rppClose?.(); return; }
  if (engine.getTracks().length > 0 || markers.length) {
    const yes = await confirmDialogAsync({
      title: 'Importar sesión de REAPER',
      message: `Esto vaciará el proyecto actual y cargará ${usable.length} ${usable.length === 1 ? 'pista' : 'pistas'} de «${ses.name}». ¿Continuar?`,
      confirmLabel: 'Importar', danger: true,
    });
    if (!yes) { api.rppClose?.(); return; }
    await resetProject();
  }
  showImportOverlay(usable.length);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  let done = 0, loaded = 0;
  for (const st of usable) {
    try {
      updateImportOverlay(done, usable.length, st.name);
      await new Promise((r) => requestAnimationFrame(r));
      const ab = await api.rppRead({ token: ses.token, ref: st.file });
      const id = `t${nextTrackId++}`;
      const role = detectStemRole(st.name);
      const kind = role && role.kind && role.kind !== 'stem' ? role.kind : undefined;
      await engine.addTrack({ id, name: st.name, arrayBuffer: ab.slice(0), kind });
      engine.setTrackColor(id, STEM_ROLE_COLORS[kind] || nextStemColor());
      engine.setClips(id, st.clips);
      engine.setTrackVolume(id, st.volume);
      engine.setTrackPan(id, st.pan);
      if (st.muted) engine.setTrackMuted(id, true);
      const ext = (st.file.match(/\.([a-z0-9]{2,4})$/i) || [, 'wav'])[1];
      const savedPath = await projectStore.saveStem(id, `${String(st.name).replace(/[^\w.-]+/g, '_')}.${ext}`, ab);
      appendTrackRow(id, savedPath);
      syncConsoleStripVol(id, Math.round(st.volume * 100));
      syncConsoleStripPan(id, Math.round(st.pan * 100));
      if (st.muted) { syncConsoleStripMute(id, true); syncRowStripMute(id, true); }
      loaded++;
    } catch (err) {
      console.error('No se pudo cargar la pista de la sesión', st, err);
      toast(`No se pudo cargar «${st.name}»: ${(err && err.message) || err}`);
    }
    done++;
    updateImportOverlay(done, usable.length, '');
  }
  api.rppClose?.();
  await new Promise((r) => setTimeout(r, 250));
  hideImportOverlay({ notify: true });
  if (!loaded) return;
  // Tempo, compás y marcadores de la sesión.
  bpm = Math.round(parsed.bpm); bpmFloat = parsed.bpm;
  beatsPerBar = parsed.beatsPerBar; beatValue = parsed.beatValue;
  accentPattern = makeDefaultAccent(beatsPerBar);
  renderAccentChips();
  const bIn = document.getElementById('stems-bpm');
  if (bIn) bIn.value = bpm;
  const sigSel = document.getElementById('stems-sig');
  if (sigSel) sigSel.value = `${beatsPerBar}/${beatValue}`;
  markers = parsed.markers.map((m) => { const c = cueForLabel(m.label); return { id: `m${nextMarkerId++}`, cueId: c ? c.id : null, label: m.label, url: c ? c.url : null, atSec: m.atSec }; });
  redrawMarkers();
  drawRuler();
  projectName = ses.name;
  const nameInput = document.getElementById('stems-project-name');
  if (nameInput) nameInput.value = projectName;
  for (const id of trackRows.keys()) drawTrackWaveform(id);
  refreshTransport();
  requestAnimationFrame(repaintAllFaders);
  scheduleSave();
  const missing = list.length - usable.length;
  showToast(`«${ses.name}»: ${loaded} ${loaded === 1 ? 'pista' : 'pistas'}, ${markers.length} marcadores, ${parsed.bpm} BPM ${beatsPerBar}/${beatValue}.${missing ? ` ${missing === 1 ? 'Falta 1 audio que no está' : `Faltan ${missing} audios que no están`} junto a la sesión.` : ''}`, missing ? 'info' : 'success', { ttl: 9000 });
}
function syncConsoleStripName(id, name) {
  const c = trackRows.get(id)?.console; if (!c) return;
  const el = c.querySelector('.stems-console-strip-name');
  if (el) { el.textContent = name; el.title = name; }
}


function buildRowHtml(track) {
  const kindLabel = kindLabelFor(track);
  // Slim strip: identification + reorder + per-track destructive actions.
  // The mixer console below owns vol / pan / mute / solo so we don't
  // duplicate the same four controls on every row.
  return `
    <aside class="stems-row-strip" draggable="true" data-drag-row>
      <div class="stems-row-top">
        <span class="stems-row-grip" title="Arrastra para reordenar" aria-hidden="true">⋮⋮</span>
        <input type="color" class="stems-row-color" data-action="color" value="${track.color || '#FBAE00'}" title="Color de la pista">
        <div class="stems-row-meta">
          <span class="stems-row-kind">${kindLabel}</span>
          <input class="stems-row-name" value="${escapeAttr(track.name)}" spellcheck="false" title="${escapeAttr(track.name)}">
        </div>
      </div>
      <div class="stems-row-actions">
        <span class="stems-ms-pair stems-row-ms">
          <button class="stems-ms stems-ms--mute ${track.muted ? 'is-on' : ''}" data-action="row-mute" title="Silenciar">M</button>
          <button class="stems-ms stems-ms--solo ${track.soloed ? 'is-on' : ''}" data-action="row-solo" title="Solo">S</button>
        </span>
        ${track.kind === 'click' || track.kind === 'guide' ? '' :
          track.kind === 'midi' ? `
        <button class="stems-row-export" data-action="piano-roll" title="Editar notas (piano roll)">
          <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="13" height="13"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v9M15 4v9M7.5 4v6M12 4v6M16.5 4v6"/></svg>
        </button>` : `
        <button class="stems-row-export" data-action="separate" title="Separar en voz e instrumental (IA, local)">
          <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="13" height="13"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
        </button>
        <button class="stems-row-export" data-action="harmony" title="Crear referencia armónica (pitch ±semitonos)">
          <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" width="13" height="13"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
        </button>`}
        <button class="stems-row-export" data-action="export" title="Exportar esta pista a MP3">
          <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="13" height="13"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        </button>
        <button class="stems-row-remove" data-action="remove" title="Eliminar">${SVG_TRASH}</button>
      </div>
    </aside>
    <div class="stems-row-lane">
      <canvas class="stems-row-canvas"></canvas>
      <div class="stems-row-grid" aria-hidden="true"></div>
    </div>
  `;
}

function buildStripHtml(track) {
  const kindLabel = kindLabelFor(track);
  return `
    <header class="stems-strip-head">
      <span class="stems-strip-kind">${kindLabel}</span>
      <input class="stems-strip-name" value="${escapeAttr(track.name)}" spellcheck="false">
      <button class="stems-strip-remove" data-action="remove" title="Eliminar">${SVG_TRASH}</button>
    </header>

    <div class="stems-strip-pan">
      <span class="stems-strip-pan-readout">${panLabel(track.pan)}</span>
      <input type="range" min="-100" max="100" value="${Math.round(track.pan * 100)}" class="stems-range stems-pan" data-action="pan" aria-label="Pan">
    </div>

    <div class="stems-strip-fader">
      <div class="stems-strip-fader-meter" aria-hidden="true"></div>
      <input type="range" min="0" max="100" value="${Math.round(track.volume * 100)}"
             class="stems-fader" data-action="vol" aria-label="Volumen" orient="vertical">
      <span class="stems-strip-vol-readout">${Math.round(track.volume * 100)}</span>
    </div>

    <footer class="stems-strip-foot">
      <button class="stems-ms stems-ms--mute ${track.muted ? 'is-on' : ''}" data-action="mute" title="Silenciar">M</button>
      <button class="stems-ms stems-ms--solo ${track.soloed ? 'is-on' : ''}" data-action="solo" title="Solo">S</button>
    </footer>
  `;
}

// Strip is now ID-only (name, color, export, remove). All mixing
// controls live in the console below — see wireConsoleStrip.
function wireStrip(root, id) {
  const nameInput = root.querySelector('.stems-row-name');
  nameInput.addEventListener('input', () => {
    engine.renameTrack(id, nameInput.value);
    syncConsoleStripName(id, nameInput.value);
    scheduleSave();
  });
  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); nameInput.blur(); }
  });

  root.querySelector('[data-action="remove"]').onclick = async () => {
    const ok = await confirmDialogAsync({
      title: 'Eliminar pista',
      message: '¿Eliminar esta pista? Puedes deshacer con Ctrl+Z.',
      confirmLabel: 'Eliminar', danger: true,
    });
    if (!ok) return;
    await deleteTracksWithUndo([id]);
  };

  // M/S en el strip de la fila — espejo de los de la consola (mismo motor,
  // sincronización en ambas direcciones).
  const rowMute = root.querySelector('[data-action="row-mute"]');
  if (rowMute) rowMute.onclick = () => {
    const next = !rowMute.classList.contains('is-on');
    applyTrackMute(id, next);
    pushHistory('Mute', () => applyTrackMute(id, !next), () => applyTrackMute(id, next));
  };
  const rowSolo = root.querySelector('[data-action="row-solo"]');
  if (rowSolo) rowSolo.onclick = () => {
    const next = !rowSolo.classList.contains('is-on');
    applyTrackSolo(id, next);
    pushHistory('Solo', () => applyTrackSolo(id, !next), () => applyTrackSolo(id, next));
  };

  const colorInput = root.querySelector('[data-action="color"]');
  if (colorInput) {
    let colorBefore = colorInput.value;
    colorInput.addEventListener('focus', () => { colorBefore = colorInput.value; });
    colorInput.oninput = (e) => {
      engine.setTrackColor(id, e.target.value);
      drawTrackWaveform(id);
      // La barra de color del canal de consola acompaña al instante.
      trackRows.get(id)?.console?.style.setProperty('--track-color', e.target.value);
      scheduleSave();
    };
    colorInput.addEventListener('change', () => {
      const oldC = colorBefore, newC = colorInput.value;
      if (oldC === newC) return;
      const applyColor = (c) => {
        engine.setTrackColor(id, c); colorInput.value = c; drawTrackWaveform(id);
        trackRows.get(id)?.console?.style.setProperty('--track-color', c);
        scheduleSave();
      };
      pushHistory('Cambiar color', () => applyColor(oldC), () => applyColor(newC));
      colorBefore = newC;
    });
  }

  const exportBtn = root.querySelector('[data-action="export"]');
  if (exportBtn) {
    exportBtn.onclick = async (e) => {
      e.stopPropagation();
      const t = engine.getTracks().find(tr => tr.id === id);
      if (!t) return;
      await runExport({
        onlyTrackIds: [id],
        suggestedName: `${projectName} - ${t.name}`
      });
    };
  }

  const separateBtn = root.querySelector('[data-action="separate"]');
  if (separateBtn) {
    separateBtn.onclick = (e) => {
      e.stopPropagation();
      openSeparateMenu(separateBtn, id);
    };
  }
  const harmonyBtn = root.querySelector('[data-action="harmony"]');
  if (harmonyBtn) {
    harmonyBtn.onclick = (e) => {
      e.stopPropagation();
      openHarmonyMenu(harmonyBtn, id);
    };
  }
  const pianoRollBtn = root.querySelector('[data-action="piano-roll"]');
  if (pianoRollBtn) {
    pianoRollBtn.onclick = (e) => {
      e.stopPropagation();
      openPianoRollForTrack(id);
    };
  }

  // Click derecho en cualquier parte de la row → menú contextual con
  // todas las acciones de la pista en un solo lugar (export, separar,
  // armonía, renombrar, color, eliminar). Duplica los botones-icono pero
  // los hace descubribles con shortcut estándar de "right-click siempre".
  root.addEventListener('contextmenu', (e) => {
    // No interferir con el menú del input de nombre o el color picker.
    if (e.target.closest('input, [contenteditable="true"]')) return;
    e.preventDefault();
    const lane = e.target.closest('.stems-row-lane');
    const atSec = lane ? (e.clientX - lane.getBoundingClientRect().left) / PX_PER_SEC : null;
    openRowContextMenu(e.clientX, e.clientY, id, atSec);
  });
}

// Menú contextual de pista (click derecho en la row) — usa EXACTAMENTE el mismo
// menú (opciones + estilo) que el clic derecho en la consola: cortar, dividir,
// copiar, normalizar, separar, armonía, exportar, renombrar, color, eliminar.
function openRowContextMenu(x, y, id, atSec = null) {
  locateTrackRow(id, { scroll: false });
  const items = buildTrackMenuItems(id);
  // Clic derecho sobre la onda: acciones del fragmento que hay en ese punto.
  const track = engine.getTracks().find(t => t.id === id);
  if (atSec != null && isEditableAudio(track)) {
    const clipId = engine.clipAt(id, atSec);
    const extra = [];
    if (clipId) extra.push({ icon: ICON_MENU_SPLIT, label: 'Dividir aquí', onSelect: () => splitSelectedAtPlayhead(atSec, [id]) });
    if (clipId && engine.getClipCount(id) > 1) {
      setSelectedClip({ trackId: id, clipId });
      extra.push({ icon: SVG_TRASH, label: 'Borrar este fragmento (Supr)', danger: true, onSelect: () => deleteClipWithUndo(id, clipId) });
    }
    items.unshift(...extra);
  }
  if (items.length) openContextMenu(x, y, items);
}

// Small popup to choose separation mode before running.
function openSeparateMenu(anchor, id) {
  document.getElementById('stems-sep-menu')?.remove();
  const menu = document.createElement('div');
  menu.className = 'stems-context-menu';
  menu.id = 'stems-sep-menu';
  const forceCpu = localStorage.getItem('livepads-stems-force-cpu') === '1';
  menu.innerHTML = `
    <button data-mode="2stem">Voz / Instrumental <span class="stems-ctx-hint">rápido</span></button>
    <button data-mode="4stem">Voz · Batería · Bajo · Otros <span class="stems-ctx-hint">lento</span></button>
    <button data-mode="6stem">6 pistas: + Guitarra y Piano aparte <span class="stems-ctx-hint">lento · nuevo</span></button>
    <button data-mode="otros">Solo "Otros" (teclados, guitarras…) <span class="stems-ctx-hint">medio</span></button>
    <button data-mode="coros">Voz principal y coros aparte <span class="stems-ctx-hint">experimental</span></button>
    <div class="stems-ctx-sep"></div>
    <button data-toggle="cpu" class="stems-ctx-toggle">${forceCpu ? '☑' : '☐'} Forzar CPU (sin GPU)</button>
    <button data-action="cloud" class="stems-ctx-toggle"><svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="13" height="13" style="vertical-align:-2px;margin-right:4px"><path d="M17.5 19a4.5 4.5 0 1 0-.42-8.98 6 6 0 1 0-11.06 3.1A3.5 3.5 0 0 0 6.5 19h11z"/></svg>Separación en la nube${getCloudConfig() ? ' ✓' : '…'}</button>
  `;
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect();
  menu.style.left = `${r.left}px`;
  menu.style.top  = `${r.bottom + 4}px`;
  requestAnimationFrame(() => {
    const mr = menu.getBoundingClientRect();
    if (mr.right > window.innerWidth) menu.style.left = `${window.innerWidth - mr.width - 8}px`;
    if (mr.bottom > window.innerHeight) menu.style.top = `${r.top - mr.height - 4}px`;
  });
  menu.querySelectorAll('[data-mode]').forEach(b => {
    b.onclick = () => { const mode = b.dataset.mode; dismiss(); onSeparateTrack(id, mode); };
  });
  const cpuToggle = menu.querySelector('[data-toggle="cpu"]');
  if (cpuToggle) cpuToggle.onclick = (ev) => {
    ev.stopPropagation();
    const next = localStorage.getItem('livepads-stems-force-cpu') === '1' ? '0' : '1';
    localStorage.setItem('livepads-stems-force-cpu', next);
    cpuToggle.textContent = `${next === '1' ? '☑' : '☐'} Forzar CPU (sin GPU)`;
  };
  const cloudBtn = menu.querySelector('[data-action="cloud"]');
  if (cloudBtn) cloudBtn.onclick = (ev) => { ev.stopPropagation(); dismiss(); openCloudConfigDialog(); };
  const close = (ev) => { if (!menu.contains(ev.target)) dismiss(); };
  // Al elegir una opción también se suelta el aviso de clic (antes quedaba colgado).
  function dismiss() { menu.remove(); document.removeEventListener('mousedown', close, true); }
  setTimeout(() => { if (menu.isConnected) document.addEventListener('mousedown', close, true); }, 0);
}

// ── Hybrid cloud separation config ────────────────────────────────
// Stored in localStorage as { provider, apiKey }. When present + online, the
// separation routes to the cloud (with automatic local fallback on failure).
// Schema v1: { provider:string, apiKey:string }. Helper de storage envuelve
// el blob con su versión y descarta valores corruptos/incompatibles.
const CLOUD_CFG_KEY = 'livepads-stems-cloud';
const CLOUD_CFG_VERSION = 1;
function getCloudConfig() {
  const c = storageRead(CLOUD_CFG_KEY, {
    version: CLOUD_CFG_VERSION,
    fallback: null,
    // Migra cualquier clave legacy (string JSON sin wrapper) que ya tuviera
    // la forma { provider, apiKey }. Nada que tocar más allá de validarla.
    migrateLegacy: (val) => (val && val.apiKey && val.provider) ? val : null,
  });
  return (c && c.apiKey && c.provider) ? c : null;
}

// Minimal config dialog (Electron disables window.prompt, so we build our own).
function openCloudConfigDialog() {
  document.getElementById('stems-cloud-cfg')?.remove();
  const cur = getCloudConfig() || { provider: 'replicate', apiKey: '' };
  const overlay = document.createElement('div');
  overlay.id = 'stems-cloud-cfg';
  overlay.className = 'stems-cloud-overlay';
  overlay.innerHTML = `
    <div class="stems-cloud-panel" role="dialog" aria-modal="true">
      <h3>Separación en la nube</h3>
      <p>Con internet y una API key, la separación se hace en la nube (más rápida y con más stems, ej. "Otros" sin guitarra). Sin internet o sin key, se usa tu GPU/CPU local. La key se guarda solo en este equipo.</p>
      <label>Proveedor</label>
      <select id="cloud-provider">
        <option value="replicate"${cur.provider === 'replicate' ? ' selected' : ''}>Replicate (Demucs, pago por uso)</option>
      </select>
      <label>API key</label>
      <input id="cloud-key" type="password" placeholder="Pega tu token aquí" value="${cur.apiKey ? cur.apiKey.replace(/"/g, '&quot;') : ''}">
      <div class="stems-cloud-actions">
        <button id="cloud-clear" class="stems-btn stems-btn--subtle">Quitar</button>
        <span style="flex:1"></span>
        <button id="cloud-cancel" class="stems-btn stems-btn--subtle">Cancelar</button>
        <button id="cloud-save" class="stems-btn stems-btn--accent">Guardar</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) close(); };
  overlay.querySelector('#cloud-cancel').onclick = close;
  overlay.querySelector('#cloud-clear').onclick = () => { storageRemove(CLOUD_CFG_KEY); close(); };
  overlay.querySelector('#cloud-save').onclick = () => {
    const provider = overlay.querySelector('#cloud-provider').value;
    const apiKey = overlay.querySelector('#cloud-key').value.trim();
    if (apiKey) storageWrite(CLOUD_CFG_KEY, { provider, apiKey }, { version: CLOUD_CFG_VERSION });
    else storageRemove(CLOUD_CFG_KEY);
    close();
  };
}

// ── Tono master (pitch shift offline en todas las pistas) ───────
// Aplica un desplazamiento de N semitonos a TODAS las pistas del proyecto
// sin alterar el tempo. A diferencia del player de Pads (que tiene un solo
// AudioBuffer y usa PitchShifter en tiempo real), el motor de Stems mezcla
// múltiples AudioBufferSourceNodes en paralelo — no podemos meter un
// PitchShifter al master sin reescribir la arquitectura de scheduling.
//
// Trade-off: el shift se hace offline (re-renderiza cada pista al cambiar
// el valor), con coste de 2-5 s por minuto de audio. A cambio: sync
// perfecto, sin glitches, ningún cambio en engine.js.
//
// Caching: los buffers originales se guardan en originalBuffers la primera
// vez que se pide un shift; volver a 0 restaura instantáneamente.
const originalBuffers = new Map();   // trackId → AudioBuffer original
let currentStemsPitch = 0;   // semitonos APLICADOS (lo que realmente suena)
let pendingPitch = 0;        // valor en la UI, todavía sin aplicar
let pitchApplying = false;

// Ajusta el valor pendiente del transposer (sin procesar audio). El render se
// dispara después con "Aplicar".
function adjustPendingPitch(delta) {
  if (pitchApplying) return;
  pendingPitch = Math.max(-12, Math.min(12, pendingPitch + delta));
  paintStemsPitchUI();
}

function paintStemsPitchUI() {
  const lbl = document.getElementById('stems-pitch-val');
  const applyBtn = document.getElementById('stems-pitch-apply');
  const dirty = pendingPitch !== currentStemsPitch;   // hay un cambio sin aplicar
  if (lbl) {
    lbl.textContent = pendingPitch > 0 ? '+' + pendingPitch : String(pendingPitch);
    lbl.classList.toggle('shifted', pendingPitch !== 0);
  }
  document.getElementById('stems-pitch-group')?.classList.toggle('shifted', pendingPitch !== 0);
  if (applyBtn) applyBtn.hidden = !dirty;
}

// Modal de selección de pistas a transponer. Por defecto deja FUERA el click y
// la guía (percusión/voces habladas suenan feo al cambiarles el tono); el
// usuario puede ajustar (p.ej. también desmarcar un click/guía que subió como
// audio). onConfirm(Set<id> | null) — null si cancela.
const STEMS_KIND_LABEL = {
  stem: 'Audio', vocals: 'Voces', drums: 'Batería', bass: 'Bajo', other: 'Otros',
  instrumental: 'Instrumental', click: 'Click', guide: 'Guía', midi: 'MIDI',
};
function openTransposeSelectModal(semitones, onConfirm) {
  const tracks = engine.getTracks();
  if (!tracks.length) { onConfirm(null); return; }
  document.getElementById('stems-transpose-overlay')?.remove();
  const overlay = document.createElement('div');
  overlay.id = 'stems-transpose-overlay';
  overlay.className = 'stt-overlay';
  const sign = semitones > 0 ? '+' : '';
  const rows = tracks.map(t => {
    const off = (t.kind === 'click' || t.kind === 'guide'); // desmarcadas por defecto
    return `<label class="stt-row">
      <input type="checkbox" data-id="${escapeHtml(t.id)}" ${off ? '' : 'checked'}>
      <span class="stt-name">${escapeHtml(t.name)}</span>
      <span class="stt-kind">${STEMS_KIND_LABEL[t.kind] || t.kind}</span>
    </label>`;
  }).join('');
  overlay.innerHTML = `
    <div class="stt-modal">
      <div class="stt-head">
        <h3>Transponer ${sign}${semitones} st</h3>
        <button class="stt-x ui-close ui-close--sm" data-act="cancel" aria-label="Cerrar">×</button>
      </div>
      <p class="stt-hint">Elige qué pistas transponer. El <b>click</b> y la <b>guía</b> van desmarcados (suenan feo al cambiarles el tono). Desmarca también cualquier click/guía que hayas subido como audio.</p>
      <div class="stt-list">${rows}</div>
      <div class="stt-actions">
        <button class="stt-btn" data-act="cancel">Cancelar</button>
        <button class="stt-btn stt-btn--primary" data-act="apply">Aplicar</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const close = () => { window.removeEventListener('keydown', onKey, true); overlay.remove(); };
  const onKey = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } };
  window.addEventListener('keydown', onKey, true);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) { close(); return; }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'cancel') { close(); return; }
    if (act === 'apply') {
      const ids = new Set([...overlay.querySelectorAll('.stt-row input:checked')].map(i => i.dataset.id));
      if (!ids.size) { toast('Marcá al menos una pista para transponer.', 'warning'); return; }
      close();
      onConfirm(ids);
    }
  });
}

async function setStemsPitchShift(semitones, opts = {}) {
  semitones = Math.max(-12, Math.min(12, semitones | 0));
  // onlyIds (opcional): Set de ids de pista a transponer. Las demás se dejan
  // intactas (p.ej. click/guía que el usuario subió y suenan feo al transponer).
  const onlyIds = opts.onlyIds || null;
  if (semitones === currentStemsPitch && !onlyIds) return;
  if (pitchApplying) { toast('Espera a que termine la aplicación anterior.', 'warning'); return; }
  const trackList = engine.getTracks();
  if (!trackList.length) {
    // Sin pistas todavía: solo actualiza el valor y la UI. Cuando lleguen,
    // se aplicará al import (ver appendTrackRow más abajo).
    currentStemsPitch = semitones;
    pendingPitch = semitones;
    paintStemsPitchUI();
    paintEffectiveKeyUI();
    return;
  }

  const wasPlaying = engine.isCurrentlyPlaying();
  const curSec = engine.getCurrentSec();
  if (wasPlaying) engine.pause();

  // Guarda originales la primera vez que vemos cada pista.
  trackList.forEach(t => {
    if (!originalBuffers.has(t.id)) {
      const b = engine.getTrackBuffer(t.id);
      if (b) originalBuffers.set(t.id, b);
    }
  });

  // Volver a 0 = restaurar originales (instantáneo).
  if (semitones === 0) {
    for (const t of trackList) {
      const orig = originalBuffers.get(t.id);
      if (orig) engine.replaceTrackBuffer(t.id, orig);
    }
    currentStemsPitch = 0;
    pendingPitch = 0;
    paintStemsPitchUI();
    paintEffectiveKeyUI();
    refreshTimelineWidth();
    redrawAllWaveforms();
    if (wasPlaying) engine.seek(curSec);
    return;
  }

  pitchApplying = true;
  const sign = semitones > 0 ? '+' : '';
  const toastUi = showSepToast(`Tono ${sign}${semitones} st`);
  try {
    const { pitchShiftBuffer } = await import('./harmonyShifter.js');
    let i = 0;
    for (const t of trackList) {
      // Saltea las pistas excluidas: se quedan en su tono original.
      if (onlyIds && !onlyIds.has(t.id)) {
        const orig = originalBuffers.get(t.id);
        if (orig) engine.replaceTrackBuffer(t.id, orig); // por si tenían un shift previo
        i++;
        continue;
      }
      const orig = originalBuffers.get(t.id);
      if (!orig) continue;
      const base = i / trackList.length;
      toastUi.update(base, `Procesando ${t.name}…`);
      const shifted = await pitchShiftBuffer(orig, semitones, {
        onProgress: (f) => toastUi.update(base + (f / trackList.length), `Procesando ${t.name}…`)
      });
      engine.replaceTrackBuffer(t.id, shifted);
      peaksCache.delete(t.id);
      drawTrackWaveform(t.id);
      i++;
    }
    currentStemsPitch = semitones;
    pendingPitch = semitones;
    paintStemsPitchUI();
    paintEffectiveKeyUI();
    toastUi.done(`✓ Tono ${sign}${semitones} st aplicado`);
    if (wasPlaying) engine.seek(curSec);
  } catch (err) {
    console.error('Stems pitch shift failed:', err);
    const raw = err && err.message || String(err);
    const msg = /startRendering|createAudioBuffer|AudioBuffer\(/i.test(raw)
      ? 'No hay memoria suficiente para transponer una pista tan larga. Cierra otros proyectos o pistas, o prueba con pistas más cortas.'
      : raw;
    toastUi.error(msg);
  } finally {
    pitchApplying = false;
  }
}

// ── Referencia armónica (pitch-shift offline) ─────────────────────
// Crea una pista nueva con el audio fuente desplazado N semitonos sin
// alterar el tempo. Útil para que coristas/segundas voces tengan una guía
// de afinación encima de la voz líder ya separada.
let harmonyRunning = false;
async function openHarmonyMenu(anchor, id) {
  if (harmonyRunning) return;
  const harm = await import('./harmonyShifter.js');
  const { HARMONY_PRESETS, HARMONY_DIATONIC, resolveDiatonic, isMinorKey } = harm;
  document.getElementById('stems-harmony-menu')?.remove();
  const menu = document.createElement('div');
  menu.id = 'stems-harmony-menu';
  menu.className = 'stems-context-menu stems-context-menu--scroll';

  // Sección diatónica — usa la tonalidad EN EL PLAYHEAD (con prioridad
  // al marker más reciente con key seteado, fallback al projectKey). Así
  // si la canción modula y el usuario marca esa sección con G, el menú
  // armónico al pararse ahí muestra G en vez de la tonalidad original.
  const refSec = engine.getCurrentSec();
  const effKey = getKeyAtTime(refSec);
  const hasKey = !!effKey;
  const isSectional = !!markers.find(mm => mm.key && mm.atSec <= refSec);
  const sourceNote = isSectional ? '(según marker de sección)' : (projectKey ? '(tonalidad del proyecto)' : '');
  const modeNote = hasKey
    ? `Tonalidad: ${effKey} (${isMinorKey(effKey) ? 'menor' : 'mayor'}) ${sourceNote}`
    : 'Fija una tonalidad arriba para activar opciones diatónicas';
  const diatonicHtml = hasKey ? `
    <div class="stems-ctx-hint" style="padding:6px 10px;color:var(--accent);font-size:10px;font-weight:600;letter-spacing:1px;">DIATÓNICAS (${effKey})</div>
    ${HARMONY_DIATONIC.map((d, idx) => {
      const semis = resolveDiatonic(d, effKey);
      return `<button data-dia="${idx}" data-st="${semis}">${d.label} (${semis > 0 ? '+' : ''}${semis} st)</button>`;
    }).join('')}
    <div class="stems-ctx-sep" style="height:1px;background:var(--border);margin:4px 6px;"></div>
  ` : '';

  menu.innerHTML = `
    <div class="stems-ctx-hint" style="padding:6px 10px;color:var(--text-muted);font-size:11px;">${modeNote}</div>
    ${diatonicHtml}
    <div class="stems-ctx-hint" style="padding:4px 10px;color:var(--text-muted);font-size:10px;font-weight:600;letter-spacing:1px;">Intervalos fijos</div>
    ${HARMONY_PRESETS.map(p => `
      <button data-st="${p.semitones}">${p.label}</button>
    `).join('')}
  `;
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect();
  menu.style.left = `${r.left}px`;
  menu.style.top  = `${r.bottom + 4}px`;
  requestAnimationFrame(() => {
    const mr = menu.getBoundingClientRect();
    if (mr.right > window.innerWidth) menu.style.left = `${window.innerWidth - mr.width - 8}px`;
    if (mr.bottom > window.innerHeight) menu.style.top = `${r.top - mr.height - 4}px`;
  });
  const close = () => { menu.remove(); document.removeEventListener('mousedown', onDoc, true); };
  const onDoc = (ev) => { if (!menu.contains(ev.target)) close(); };
  setTimeout(() => document.addEventListener('mousedown', onDoc, true), 0);
  menu.querySelectorAll('[data-st]').forEach(b => {
    b.onclick = () => {
      close();
      const semis = parseInt(b.dataset.st, 10);
      // Si es preset diatónico, el nombre incluye la clave para trazabilidad.
      if (b.dataset.dia != null) {
        const d = HARMONY_DIATONIC[+b.dataset.dia];
        runHarmonyShift(id, semis, `${d.name} en ${effKey}`);
      } else {
        const preset = HARMONY_PRESETS.find(p => p.semitones === semis);
        runHarmonyShift(id, semis, preset?.name || `${semis}st`);
      }
    };
  });
}

async function runHarmonyShift(id, semitones, presetName) {
  if (harmonyRunning) { toast('Espera a que termine la referencia anterior.', 'warning'); return; }
  const track = engine.getTracks().find(t => t.id === id);
  const buffer = engine.getTrackBuffer(id);
  if (!track || !buffer) return;
  const baseName = track.name.replace(/\.(wav|mp3|ogg|aac|m4a|flac)$/i, '');

  harmonyRunning = true;
  const toastUi = showSepToast(`${baseName} → ${presetName}`);
  try {
    const { pitchShiftBuffer } = await import('./harmonyShifter.js');
    toastUi.update(0.02, 'Generando referencia armónica…');
    const shifted = await pitchShiftBuffer(buffer, semitones, {
      onProgress: (f) => toastUi.update(Math.max(0.02, f), 'Procesando…')
    });
    toastUi.update(1, 'Creando pista…');
    const ch0 = shifted.getChannelData(0).slice();
    const ch1 = shifted.numberOfChannels > 1 ? shifted.getChannelData(1).slice() : ch0;
    await addSeparatedTrack(`${baseName} — ${presetName}`, [ch0, ch1], shifted.sampleRate, 'other');
    toastUi.done(`✓ Referencia ${presetName} creada`);
  } catch (err) {
    console.error('Harmony shift failed:', err);
    toastUi.error(err.message || String(err));
  } finally {
    harmonyRunning = false;
  }
}

// ── Local AI stem separation (voz / instrumental) ────────────────
let separating = false;
// Bounded cache of the LAST separation result, keyed by source track + mode +
// buffer length. Lets an immediate re-separation (e.g. after undo) reuse the
// result instead of re-running the heavy model. Kept to a single entry to
// cap memory (stem buffers are large).
let lastSeparation = null;
async function onSeparateTrack(id, mode = '2stem') {
  if (separating) return;
  if (!proOnly('Separar pistas con IA')) return;
  if (!window.electronAPI?.stemsSeparate) {
    toast('La separación de stems no está disponible en esta versión.', 'warning');
    return;
  }
  const track = engine.getTracks().find(t => t.id === id);
  const buffer = engine.getTrackBuffer(id);
  if (!track || !buffer) return;

  const cacheKey = `${id}:${mode}:${buffer.length}`;
  const baseName = track.name.replace(/\.(wav|mp3|ogg|aac|m4a|flac)$/i, '');

  // Confirmación: el proceso es pesado (1-2 min en un PC modesto), consume
  // CPU/RAM y bloquea otras separaciones. Mejor avisar antes que dejar al
  // usuario preguntándose qué pasa.
  const modeLabel = mode === '2stem' ? 'Voz / Instrumental'
                  : mode === '4stem' ? 'Voz · Batería · Bajo · Otros'
                  : mode === '6stem' ? 'Voz · Batería · Bajo · Guitarra · Piano · Otros'
                  : mode === 'coros' ? 'Voz principal · Coros (experimental)'
                  : 'Solo "Otros"';
  const reuseCached = lastSeparation && lastSeparation.key === cacheKey;
  if (!reuseCached) {
    const ok = await confirmDialogAsync({
      title: 'Separar pista con IA',
      message: `"${baseName}" → ${modeLabel}.\nPuede tardar 1-2 minutos y consume CPU. Mientras se procesa, no podrás separar otra pista.`,
      confirmLabel: 'Separar', danger: false,
    });
    if (!ok) return;
  }

  separating = true;
  const toast = showSepToast(track.name);

  // Cache hit → build the tracks from the stored result, no model run.
  if (lastSeparation && lastSeparation.key === cacheKey) {
    try {
      toast.update(1, 'Usando resultado en caché…');
      for (const stem of lastSeparation.stems) {
        await addSeparatedTrack(`${baseName} — ${stem.name}`, stem.channels, lastSeparation.sampleRate, stem.kind);
      }
      toast.done(`✓ ${baseName}: ${lastSeparation.stems.length} pistas (caché)`);
    } catch (err) {
      console.error('Cache rehydrate failed:', err);
      toast.error(err.message || String(err));
    } finally {
      separating = false;
    }
    return;
  }

  // Cloud route (hybrid): if a provider + key are configured AND we're online,
  // offload to the cloud. ANY failure falls through to the local model below,
  // so live use is never blocked.
  const cloudCfg = getCloudConfig();
  if (cloudCfg && mode !== 'coros' && navigator.onLine && window.electronAPI.stemsSeparateCloud) {   // voz principal/coros: solo en local
    try {
      toast.update(0.05, `Separando en la nube (${cloudCfg.provider})…`);
      const wavBytes = new Uint8Array(audioBufferToWav(buffer));
      const res = await window.electronAPI.stemsSeparateCloud({
        wav: wavBytes, provider: cloudCfg.provider, apiKey: cloudCfg.apiKey, mode,
      });
      const bytes = res && res.audio;
      if (bytes) {
        const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        const ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
        const decoded = await engine.decodeAudio(ab);
        const ch = [decoded.getChannelData(0), decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : decoded.getChannelData(0)];
        await addSeparatedTrack(`${baseName} — ${res.name || 'Otros'}`, ch, decoded.sampleRate, res.kind || 'other');
        toast.done(`✓ ${baseName}: ${res.name || 'Otros'} (nube)`);
        separating = false;
        return;
      }
    } catch (err) {
      console.warn('Cloud separation failed, falling back to local:', err);
      toast.update(0.05, 'Nube no disponible, usando local…');
    }
  }

  const unsubscribe = window.electronAPI.onStemsSeparateProgress(({ fraction, stage, ep }) => {
    // Mostrar GPU/CPU en el toast apenas el motor lo informa (no solo al final).
    const epTag = ep ? (ep === 'dml' ? ' · GPU' : ' · CPU') : '';
    toast.update(fraction, (stage || '') + epTag);
  });

  try {
    const ch0 = buffer.getChannelData(0).slice();
    const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1).slice() : ch0;
    const forceCpu = localStorage.getItem('livepads-stems-force-cpu') === '1';
    toast.update(0.03, forceCpu ? 'Preparando — CPU (forzado)…' : 'Preparando — detectando GPU…');
    const result = await window.electronAPI.stemsSeparate({
      channels: [ch0, ch1],
      sampleRate: buffer.sampleRate,
      mode,
      ep: forceCpu ? 'cpu' : undefined,
    });

    if (result && result.cancelled) { toast.cancelled(); return; }

    // Cache the result (single entry) for an instant re-run.
    lastSeparation = { key: cacheKey, sampleRate: result.sampleRate, stems: result.stems };

    toast.update(1, 'Creando pistas…');
    for (const stem of result.stems) {
      await addSeparatedTrack(`${baseName} — ${stem.name}`, stem.channels, result.sampleRate, stem.kind);
    }
    const epLabel = result.ep === 'dml' ? ' · GPU' : ' · CPU';
    toast.done(`✓ ${baseName}: ${result.stems.length} pistas${epLabel}`);
  } catch (err) {
    console.error('Separation failed:', err);
    toast.error(err.message || String(err));
  } finally {
    unsubscribe && unsubscribe();
    separating = false;
  }
}

// Non-modal corner toast so separation runs in the background while the
// user keeps editing. Returns { update, done, error }.
function showSepToast(trackName) {
  const el = document.createElement('div');
  el.className = 'stems-sep-toast';
  el.innerHTML = `
    <div class="stems-sep-toast-head">
      <span class="stems-sep-toast-spin" aria-hidden="true"></span>
      <div class="stems-sep-toast-text">
        <strong>Separando pista</strong>
        <span class="stems-sep-toast-name">${escapeHtml(trackName)}</span>
      </div>
      <span class="stems-sep-toast-pct">0%</span>
      <button class="stems-sep-toast-cancel ui-close ui-close--sm" title="Cancelar separación" aria-label="Cancelar">✕</button>
    </div>
    <div class="stems-sep-toast-stage">Preparando audio</div>
    <div class="stems-sep-toast-bar"><div class="stems-sep-toast-fill"></div></div>
  `;
  document.body.appendChild(el);
  const fill  = el.querySelector('.stems-sep-toast-fill');
  const pct   = el.querySelector('.stems-sep-toast-pct');
  const stage = el.querySelector('.stems-sep-toast-stage');
  const cancelBtn = el.querySelector('.stems-sep-toast-cancel');
  cancelBtn.onclick = () => {
    cancelBtn.disabled = true;
    stage.textContent = 'Cancelando…';
    try { window.electronAPI.stemsSeparateCancel(); } catch (_) {}
  };
  requestAnimationFrame(() => el.classList.add('is-in'));
  const remove = (delay) => setTimeout(() => {
    el.classList.remove('is-in');
    setTimeout(() => el.remove(), 280);
  }, delay);
  return {
    update(fraction, label) {
      const p = Math.round((fraction || 0) * 100);
      fill.style.width = `${p}%`;
      pct.textContent = `${p}%`;
      if (label) stage.textContent = label;
    },
    done(msg) {
      el.classList.add('is-done');
      el.querySelector('.stems-sep-toast-spin')?.remove();
      cancelBtn.remove();
      stage.textContent = msg;
      fill.style.width = '100%';
      pct.textContent = '✓';
      remove(2600);
    },
    error(msg) {
      // Persistente: el error queda hasta que el usuario lo cierre (antes se
      // iba en 4.5s y se perdía si estaba mirando otra cosa). El ✕ lo cierra.
      el.classList.add('is-error');
      el.querySelector('.stems-sep-toast-spin')?.remove();
      stage.textContent = msg;
      pct.textContent = '⚠';
      cancelBtn.disabled = false;
      cancelBtn.title = 'Cerrar'; cancelBtn.setAttribute('aria-label', 'Cerrar');
      cancelBtn.onclick = () => { el.classList.remove('is-in'); setTimeout(() => el.remove(), 280); };
    },
    cancelled() {
      el.querySelector('.stems-sep-toast-spin')?.remove();
      cancelBtn.remove();
      stage.textContent = 'Separación cancelada';
      remove(1800);
    },
  };
}

// Build a stereo AudioBuffer from [L,R] Float32 and add it as a new track,
// persisting the audio as MP3 (much lighter on disk than WAV).
async function addSeparatedTrack(name, channels, sampleRate, kind) {
  const ctx = engine.getAudioContext();
  const len = channels[0].length;
  const buffer = ctx.createBuffer(2, len, sampleRate);
  buffer.copyToChannel(Float32Array.from(channels[0]), 0);
  buffer.copyToChannel(Float32Array.from(channels[1] || channels[0]), 1);
  const mp3 = audioBufferToMp3(buffer);
  const tid = `sep-${nextTrackId++}`;
  await engine.addTrack({ id: tid, name, audioBuffer: buffer, kind });
  const savedPath = await projectStore.saveStem(tid, `${kind}.mp3`, mp3);
  appendTrackRow(tid, savedPath);
  refreshTransport();
  scheduleSave();
}

// Encode an AudioBuffer to MP3 (192 kbps stereo) via lamejs. Returns an
// ArrayBuffer for projectStore.saveStem.
// Exporta CADA pista por separado (MP3) en un ZIP: para llevar los stems a otra
// app/DAW, a otro equipo o a los músicos. Respeta el nombre de cada pista.
async function exportTracksZip() {
  const tracks = engine.getTracks().filter(t => engine.getTrackBuffer(t.id));
  if (!tracks.length) { showToast('No hay pistas para exportar.', 'info'); return; }
  if (!window.electronAPI?.saveZipFile) { showToast('Esta versión de la app no puede guardar ZIP.', 'error'); return; }
  if (importBusy()) return;
  showImportOverlay(tracks.length, { verb: 'Exportando' });
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  try {
    const zip = createZip();
    let done = 0;
    for (const t of tracks) {
      updateImportOverlay(done, tracks.length, t.name || 'pista');
      await new Promise(r => requestAnimationFrame(r));
      const mp3 = audioBufferToMp3(engine.getTrackBuffer(t.id));
      const safe = String(t.name || 'pista').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'pista';
      zip.add(`${String(done + 1).padStart(2, '0')} - ${safe}.mp3`, mp3);
      done++;
      updateImportOverlay(done, tracks.length, '');
    }
    const bytes = zip.finish();
    const name = `${projectName || 'pistas'} - pistas`;
    const saved = await window.electronAPI.saveZipFile({ suggestedName: name, buffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
    if (saved) showToast(`✓ ${tracks.length} pistas exportadas (${(bytes.length / 1048576).toFixed(1)} MB).`, 'success');
  } catch (e) {
    console.error('Export de pistas falló', e);
    toast('No se pudieron exportar las pistas: ' + (e.message || e));
  } finally {
    hideImportOverlay();
  }
}

async function removeTrackById(id) {
  const row = trackRows.get(id);
  engine.removeTrack(id);
  if (row) {
    await projectStore.removeStem(row.row.dataset.path);
    row.row.remove();
    if (row.console) row.console.remove();
  }
  trackRows.delete(id);
  peaksCache.delete(id);
  originalBuffers.delete(id);
  trackNotes.delete(id);
  trackInstrument.delete(id);
  trackLoopInstrument.delete(id);
  if (trackRows.size === 0) {
    const empty = document.getElementById('stems-empty');
    if (empty) empty.hidden = false;
    document.getElementById('workspace-stems')?.classList.remove('has-tracks');
    // Volver al estado "sin pistas" limpio. Sin esto, el timeline quedaba
    // alargado: el playhead conserva su transform en la posición vieja y eso
    // genera overflow scrollable. Paramos, reseteamos zoom/playhead a 0 y
    // llevamos el scroll al inicio.
    try { engine.stop(); } catch (_) {}
    applyPlayingState(false);
    setZoom(40); // zoom por defecto → ancho del timeline vuelve al del estado vacío
    applyTimeUpdate(0); // playhead a 0 (elimina el overflow)
    const arrange = document.getElementById('stems-arrange');
    if (arrange) arrange.scrollLeft = 0;
  }
  selectedTrackIds.delete(id);
  refreshTransport();
  refreshTimelineWidth();
  reflectSoloHighlights();
  scheduleSave();
}

// ── Multi-selección de pistas (Ctrl/Cmd + clic) ─────────────────────────────
// Permite seleccionar varias pistas y eliminarlas de golpe (tecla Supr o el
// botón de la barra de selección). Escape limpia la selección.
const selectedTrackIds = new Set();

function updateTrackSelectionUI() {
  for (const [id, entry] of trackRows) {
    const on = selectedTrackIds.has(id);
    entry.row.classList.toggle('is-selected', on);
    // La consola se ilumina igual: TODAS las pistas seleccionadas, no solo
    // la última clickeada.
    if (entry.console) entry.console.classList.toggle('is-selected', on);
  }
  const bar = document.getElementById('stems-sel-bar');
  const n = selectedTrackIds.size;
  if (bar) {
    bar.hidden = n === 0;
    const lbl = bar.querySelector('.stems-sel-count');
    if (lbl) lbl.textContent = `${n} pista${n === 1 ? '' : 's'} seleccionada${n === 1 ? '' : 's'}`;
  }
}

function toggleTrackSelection(id) {
  if (selectedTrackIds.has(id)) selectedTrackIds.delete(id); else selectedTrackIds.add(id);
  updateTrackSelectionUI();
}

function clearTrackSelection() {
  if (!selectedTrackIds.size) return;
  selectedTrackIds.clear();
  updateTrackSelectionUI();
}

function selectAllTracks() {
  selectedTrackIds.clear();
  for (const id of trackRows.keys()) selectedTrackIds.add(id);
  updateTrackSelectionUI();
}

// Contrae/expande la consola para liberar alto y ver más pistas del timeline.
// El estado se recuerda entre sesiones (localStorage).
const CONSOLE_COLLAPSE_KEY = 'stems-console-collapsed';
function setConsoleCollapsed(collapsed, persist = true) {
  const section = document.getElementById('stems-console');
  if (!section) return;
  section.classList.toggle('is-collapsed', collapsed);
  // La chevron (span) rota; el botón-toggle lleva el título/aria.
  const chevron = document.getElementById('stems-console-collapse');
  if (chevron) chevron.classList.toggle('is-collapsed', collapsed);
  const toggle = document.getElementById('stems-console-toggle');
  if (toggle) {
    toggle.title = collapsed ? 'Expandir consola' : 'Contraer consola';
    toggle.setAttribute('aria-label', toggle.title);
  }
  if (persist) { try { localStorage.setItem(CONSOLE_COLLAPSE_KEY, collapsed ? '1' : '0'); } catch {} }
  // El alto del área de pistas cambió: redibuja la regla/timeline.
  refreshTimelineWidth();
  // Al expandir, los faders recuperan alto: repíntalos por si alguno se creó
  // colapsado/sin layout y quedó sin el relleno.
  if (!collapsed) requestAnimationFrame(repaintAllFaders);
}
function wireConsoleCollapse(root) {
  const toggle = root.querySelector('#stems-console-toggle');
  if (!toggle) return;
  // Sin preferencia guardada, en ventanas bajas la consola arranca contraída
  // (para dejarle alto al timeline) y NO se guarda como elección del usuario.
  let pref = null;
  try { pref = localStorage.getItem(CONSOLE_COLLAPSE_KEY); } catch {}
  const auto = pref === null && window.innerHeight < 700;
  setConsoleCollapsed(pref === '1' || auto, !auto);
  toggle.addEventListener('click', () => {
    const section = document.getElementById('stems-console');
    setConsoleCollapsed(!section?.classList.contains('is-collapsed'));
  });
}

// Alto de la consola AJUSTABLE arrastrando su borde superior. El timeline
// (arrange, flex:1) absorbe el cambio → no se deforma. Se recuerda en localStorage.
const CONSOLE_H_KEY = 'stems-console-h';
function wireConsoleResize(root) {
  const section = root.querySelector('#stems-console');
  const handle  = root.querySelector('#stems-console-resize');
  if (!section || !handle) return;
  // Restaurar alto guardado.
  try { const h = parseInt(localStorage.getItem(CONSOLE_H_KEY), 10); if (h) section.style.setProperty('--stems-console-h', h + 'px'); } catch {}
  const clamp = (h) => Math.max(150, Math.min(Math.round(window.innerHeight * 0.72), h));
  let dragging = false, startY = 0, startH = 0;
  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    startY = e.clientY;
    startH = section.getBoundingClientRect().height;
    try { handle.setPointerCapture(e.pointerId); } catch {}
    document.body.style.cursor = 'ns-resize';
    e.preventDefault();
  });
  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const h = clamp(startH + (startY - e.clientY)); // arrastrar hacia ARRIBA = más alto
    section.style.setProperty('--stems-console-h', h + 'px');
    repaintAllFaders();
  });
  const end = (e) => {
    if (!dragging) return;
    dragging = false;
    document.body.style.cursor = '';
    try { handle.releasePointerCapture(e.pointerId); } catch {}
    try { localStorage.setItem(CONSOLE_H_KEY, String(Math.round(section.getBoundingClientRect().height))); } catch {}
    refreshTimelineWidth();
    requestAnimationFrame(repaintAllFaders);
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

// ── Piano virtual ─────────────────────────────────────────────────
function wirePiano(root) {
  const container = root.querySelector('#stems-piano');
  if (!container) return;
  mountPianoPanel(container, {
    onOpenChange: paintPianoToggle,
    onRecordStart: onPianoRecordStart,
    onRecordNote: onPianoRecordNote,
    onRecordStop: onPianoRecordStop,
    getBpm: () => bpmFloat,
  });
  // El botón de piano vive en el topbar global (#btn-piano-pads); en Stems
  // dispara togglePiano() vía app.js. Acá solo queda el doble-clic del piano roll.
  // Doble clic en una fila MIDI abre el piano roll.
  const rows = root.querySelector('#stems-rows');
  if (rows) rows.addEventListener('dblclick', (e) => {
    if (e.target.closest('.stems-row-strip')) return;   // no en el strip de controles
    const row = e.target.closest('.stems-row');
    const id = row?.dataset.trackId;
    if (!id) return;
    const t = engine.getTracks().find(tr => tr.id === id);
    if (t?.kind === 'midi') { e.preventDefault(); openPianoRollForTrack(id); }
  });
}

function paintPianoToggle(open) {
  // El botón del piano de Stems ahora vive en el topbar global.
  const btn = document.getElementById('btn-piano-pads');
  if (!btn) return;
  btn.classList.toggle('is-active', open);
  btn.setAttribute('aria-pressed', open ? 'true' : 'false');
}

// ── Pistas MIDI (piano) ───────────────────────────────────────────
// Buffer de silencio (placeholder mientras la pista MIDI no tiene audio).
function makeSilentBuffer(sec) {
  const ctx = engine.getAudioContext();
  const sr = ctx.sampleRate;
  return ctx.createBuffer(2, Math.max(1, Math.ceil((sec || 1) * sr)), sr);
}
// Notas {startSec,durationSec} → eventos {startSec,endSec} para el sampler.
function notesToEvents(notes) {
  return notes.map(n => ({ midi: n.midi, velocity: n.velocity, startSec: n.startSec, endSec: n.startSec + n.durationSec }));
}

// Grabar: crea la pista MIDI al instante (vacía, con buffer silencioso) para que
// las notas aparezcan en vivo. El audio real se rinde al parar (re-bounce).
async function onPianoRecordStart() {
  try {
    const id = `t${nextTrackId++}`;
    const inst = getInstrument();
    const silent = makeSilentBuffer(Math.max(2, projectDurationSec()));
    await engine.addTrack({ id, name: instLabel(inst), audioBuffer: silent, kind: 'midi' });
    engine.setTrackColor(id, nextStemColor());
    trackNotes.set(id, []);
    trackInstrument.set(id, inst);
    activeRecId = id;
    appendTrackRow(id, null);
    refreshTransport();
  } catch (e) {
    console.error('No se pudo crear la pista de piano', e);
    activeRecId = null;
  }
}

// Cada nota grabada se agrega en vivo y se repinta la fila.
function onPianoRecordNote(note) {
  if (!activeRecId) return;
  const arr = trackNotes.get(activeRecId);
  if (!arr) return;
  arr.push(note);
  drawTrackWaveform(activeRecId);   // delega a drawMidiRow
}

// Parar: rinde el audio de la pista a partir de las notas y persiste.
async function onPianoRecordStop() {
  const id = activeRecId;
  activeRecId = null;
  if (!id) return;
  const notes = trackNotes.get(id) || [];
  if (!notes.length) {
    await removeTrackById(id);
    showToast('No se grabaron notas.', 'info');
    return;
  }
  await rebounceMidiTrack(id);
  scheduleSave();
  showToast('Pista de piano grabada. Doble clic en la fila para editar las notas.', 'success');
}

// Re-renderiza el audio (freeze) de una pista MIDI desde sus notas y actualiza
// el stem en disco. Mismo patrón que la regeneración del click.
async function rebounceMidiTrack(id) {
  const notes = trackNotes.get(id) || [];
  let lengthSec = projectDurationSec();
  for (const n of notes) lengthSec = Math.max(lengthSec, n.startSec + n.durationSec);
  lengthSec += 0.3;
  const inst = trackInstrument.get(id) || 'piano';
  let buffer = notes.length ? await renderEventsToBuffer(notesToEvents(notes), lengthSec, inst, { bpm: bpmFloat }) : null;
  if (!buffer) buffer = makeSilentBuffer(Math.max(1, lengthSec));
  engine.replaceTrackBuffer(id, buffer);
  const entry = trackRows.get(id);
  if (entry) {
    const oldPath = entry.row.dataset.path;
    const bytes = audioBufferToMp3(buffer);
    const savedPath = await projectStore.saveStem(id, 'piano.mp3', bytes);
    entry.row.dataset.path = savedPath || '';
    if (oldPath && oldPath !== savedPath) { try { await projectStore.removeStem(oldPath); } catch (_) {} }
  }
  peaksCache.delete(id);
  drawTrackWaveform(id);
  refreshTransport();
}

// ── Cheat-sheet de atajos del timeline ────────────────────────────
const STEMS_SHORTCUTS = [
  ['Espacio', 'Reproducir / pausar'],
  ['R', 'Grabarte encima (empezar / terminar la toma)'],
  ['Clic en el timeline', 'Mover el cursor y enfocar la pista'],
  ['Ctrl + clic en pista', 'Seleccionar varias'],
  ['Ctrl + A', 'Seleccionar todas las pistas'],
  ['Arrastrar la onda', 'Mover la pista (en grupo si hay selección)'],
  ['← →', 'Mover la pista o el fragmento elegido 10 ms (preciso)'],
  ['Shift + ← →', 'Moverlo 1 ms (finísimo)'],
  ['Ctrl + ← →', 'Moverlo un paso del imán (o un tiempo si está en Libre)'],
  ['N', 'Imán encendido / apagado (Alt al arrastrar = libre)'],
  ['Arrastrar la regla', 'Seleccionar un rango (silenciar / fade / exportar el tramo)'],
  ['Ctrl + X', 'Recortar el inicio (antes del cursor)'],
  ['Ctrl + E', 'Dividir la pista en el cursor'],
  ['Ctrl + C / Ctrl + V', 'Copiar / pegar pista(s) en el cursor'],
  ['Supr / Retroceso', 'Eliminar el fragmento elegido, o la(s) pista(s) seleccionada(s)'],
  ['Ctrl + Z / Ctrl + Y', 'Deshacer / rehacer'],
  ['Av Pág / Re Pág', 'Ir a la sección siguiente / anterior'],
  ['Mayús + L', 'Repetir la sección actual'],
  ['Alt + S / Alt + M', 'Solo / silenciar la pista enfocada'],
  ['M', 'Añadir un marcador en el cursor'],
  ['Marcador enfocado + ← →', 'Mover el marcador (Shift = más fino)'],
  ['Alt + rueda', 'Zoom horizontal del timeline'],
  ['Ctrl + rueda', 'Altura de las pistas'],
  ['Clic derecho en la consola', 'Menú de la pista (dividir, normalizar, separar, exportar…)'],
  ['?', 'Mostrar esta ayuda'],
  ['Esc', 'Parar todo / limpiar selección'],
];
function openShortcutsCheatSheet() {
  document.getElementById('stems-shortcuts-overlay')?.remove();
  const overlay = document.createElement('div');
  overlay.id = 'stems-shortcuts-overlay';
  overlay.className = 'stems-newsong-overlay';
  overlay.innerHTML = `<div class="stems-newsong-modal stems-shortcuts">
    <div class="stems-shortcuts-head"><h3 class="stems-shortcuts-title">Atajos de Stems</h3><button class="stems-shortcuts-x" data-action="close" type="button" title="Cerrar" aria-label="Cerrar"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>
    <div class="stems-shortcuts-list">
      ${STEMS_SHORTCUTS.map(([k, d]) => `<div class="stems-shortcut-row"><kbd>${escapeHtml(k)}</kbd><span>${escapeHtml(d)}</span></div>`).join('')}
    </div>
    <button class="gi-edit-btn cancel" data-action="close" type="button">Cerrar</button>
  </div>`;
  document.body.appendChild(overlay);
  const modal = overlay.querySelector('.stems-newsong-modal');
  const pop = pushModal(() => close(), modal);
  const close = () => { try { pop(); } catch (_) {} overlay.remove(); };
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay || e.target.closest('[data-action="close"]')) close();
  });
}

// ── Cortar pistas en el cursor (Ctrl+X) ───────────────────────────
// Recorta el audio ANTES del playhead de las pistas seleccionadas (multi-
// selección con Ctrl+clic; si no hay, la pista enfocada). El resto se queda EN
// SU LUGAR (empieza en el cursor); el usuario lo reubica arrastrando (en grupo
// si hay varias seleccionadas). Es destructivo y se persiste (re-guarda el stem
// recortado); para recuperar el audio completo hay que reimportarlo.
function makeTrimmedBuffer(buffer, removeSec) {
  const ctx = engine.getAudioContext();
  const sr = buffer.sampleRate;
  const start = Math.min(buffer.length, Math.max(0, Math.round(removeSec * sr)));
  const len = buffer.length - start;
  if (len <= 0) return null;
  const out = ctx.createBuffer(buffer.numberOfChannels, len, sr);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    out.getChannelData(ch).set(buffer.getChannelData(ch).subarray(start, start + len));
  }
  fadeIn(out); // suaviza el nuevo inicio (anti-click)
  return out;
}

async function cutSelectedAtPlayhead() {
  if (pitchApplying) return;
  const ids = targetTrackIds();
  if (!ids.length) { showToast('Selecciona una pista (Ctrl+clic) o haz clic en una para cortar.', 'info'); return; }
  const P = engine.getCurrentSec();
  if (P <= 0.02) { showToast('Mové el cursor (clic en el timeline) al punto de corte.', 'info'); return; }

  const trackById = new Map(engine.getTracks().map(t => [t.id, t]));
  const undos = [], redos = [], clipOps = [];
  let cut = 0;
  for (const id of ids) {
    const entry = trackRows.get(id);
    const track = trackById.get(id);
    if (!entry || !track || !isEditableAudio(track)) continue; // no click/guía/midi
    const buf = engine.getTrackBuffer(id);
    if (!buf) continue;
    // Pista con fragmentos: se quitan los que acaban antes del cursor y se
    // recorta el que lo cruza (sin tocar el audio).
    if (engine.getClipCount(id) > 1) {
      const before = clipsSnapshot(id);
      const clips = engine.getClips(id);
      if (!clips.some(c => c.endSec > P + 0.02)) continue;
      for (const c of clips) {
        if (c.endSec <= P) engine.removeClip(id, c.id);
        else if (c.startSec < P) engine.setClipTrimStart(id, c.id, c.trimStartSec + (P - c.startSec));
      }
      afterClipEdit(id);
      clipOps.push({ id, before, after: clipsSnapshot(id) });
      cut++;
      continue;
    }
    const O = engine.getTrackOffset(id);
    const trimSec = Math.max(0, P - O);
    // El resto se queda en su lugar: lo que sonaba en el cursor sigue en el
    // cursor (offset = P). Sin trim (P<=O) la pista no se mueve (offset = O).
    const newOffset = Math.max(O, P);
    if (trimSec <= 0) continue;
    const trimmed = makeTrimmedBuffer(buf, trimSec);
    if (!trimmed) continue; // el corte se come toda la pista → la dejamos igual
    undos.push({ id, buffer: buf, offset: O });
    redos.push({ id, buffer: trimmed, offset: newOffset });
    await setTrackBufferPersist(id, trimmed, newOffset);
    cut++;
  }
  if (cut) {
    scheduleSave();
    pushHistory('Recortar',
      () => { undos.forEach(s => setTrackBufferPersist(s.id, s.buffer, s.offset)); clipOps.forEach(o => restoreClips(o.id, o.before)); scheduleSave(); },
      () => { redos.forEach(s => setTrackBufferPersist(s.id, s.buffer, s.offset)); clipOps.forEach(o => restoreClips(o.id, o.after)); scheduleSave(); });
    showToast(`✂️ Recortado ${cut} pista${cut > 1 ? 's' : ''} en el cursor. Ctrl+Z para deshacer.`, 'success');
  } else {
    showToast('No hay audio que recortar antes del cursor en la selección.', 'info');
  }
}

// ── Dividir / copiar / pegar pistas ───────────────────────────────
// Pista de audio editable = cualquiera que no sea click/guía/MIDI (las
// importadas son kind 'stem', mostradas como "AUDIO").
function isEditableAudio(track) {
  return !!track && track.kind !== 'click' && track.kind !== 'guide' && track.kind !== 'midi';
}

// Devuelve un AudioBuffer con el rango [startSec, endSec) del original.
function sliceBuffer(buffer, startSec, endSec) {
  const ctx = engine.getAudioContext();
  const sr = buffer.sampleRate;
  const s = Math.max(0, Math.round(startSec * sr));
  const e = Math.min(buffer.length, Math.round(endSec * sr));
  if (e - s <= 0) return null;
  const out = ctx.createBuffer(buffer.numberOfChannels, e - s, sr);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    out.getChannelData(ch).set(buffer.getChannelData(ch).subarray(s, e));
  }
  return out;
}

// Crea una pista de audio NUEVA desde un buffer (al final de la lista) y la
// persiste. Hereda color/pan/volumen si se pasan. Usado por dividir y pegar.
async function addAudioTrackFromBuffer({ buffer, name, color, offsetSec = 0, pan, volume, kind = 'stem', clips, cloudRef }) {
  const id = `t${nextTrackId++}`;
  await engine.addTrack({ id, name: name || 'Pista', audioBuffer: buffer, kind, offsetSec });
  if (Array.isArray(clips) && clips.length) engine.setClips(id, clips.map(({ id: _old, ...c }) => c));
  engine.setTrackColor(id, color || nextStemColor());
  if (typeof pan === 'number') engine.setTrackPan(id, pan);
  if (typeof volume === 'number') engine.setTrackVolume(id, volume);
  let savedPath = '';
  if (cloudRef) savedPath = cloudRef;   // desde la nube: no se escribe nada en disco
  else {
    try { savedPath = (await projectStore.saveStem(id, 'clip.wav', audioBufferToWav(buffer))) || ''; }
    catch (e) { console.warn('No se pudo guardar la pista nueva:', e); }
  }
  appendTrackRow(id, savedPath);
  return id;
}

// ── Pistas «desde la nube» ───────────────────────────────────────────────
// En el proyecto se guarda «lpcloud:{…}»: qué loop es y cómo se ajustó (tempo,
// tono, repeticiones). Al reabrir se vuelve a traer y a ajustar igual.
const CLOUD_PREFIX = 'lpcloud:';
const isCloudPath = (p) => typeof p === 'string' && p.startsWith(CLOUD_PREFIX);
function cloudRefFor(loop, fit, opts) {
  const l = { id: loop.id, audio_path: loop.audio_path, bpm: loop.bpm, musical_key: loop.musical_key,
    bars: loop.bars, beats_per_bar: loop.beats_per_bar, instrument: loop.instrument, title: loop.title };
  return CLOUD_PREFIX + encodeURIComponent(JSON.stringify({ v: 1, loop: l, fit, opts }));
}
async function restoreCloudTrack(p) {
  const spec = JSON.parse(decodeURIComponent(p.slice(CLOUD_PREFIX.length)));
  const raw = await engine.decodeAudio(await streamLoopAudio(spec.loop));
  return renderLoop(raw, spec.fit, spec.opts || {});
}
// Pistas de la nube que no se pudieron traer al abrir (sin internet): se
// conservan tal cual en project.json para no perderlas al guardar.
let unrestoredCloudTracks = [];
// «Guardar en este equipo»: la pista deja de depender de internet.
async function keepCloudTrackLocal(id) {
  const entry = trackRows.get(id);
  const buf = engine.getTrackBuffer(id);
  if (!entry || !buf) return;
  try {
    const saved = await projectStore.saveStem(id, 'clip.wav', audioBufferToWav(buf));
    if (saved) {
      entry.row.dataset.path = saved;
      entry.row.classList.remove('is-cloud');
      entry.row.removeAttribute('title');
      scheduleSave();
      showToast('Pista guardada en este equipo: ya funciona sin internet.', 'success');
    }
  } catch (e) { showToast('No se pudo guardar la pista en este equipo.', 'error'); }
}

// ── Biblioteca de stems: loops oficiales ajustados al proyecto ─────────────
// El panel (libraryPanel.js) explora y escucha; aquí se baja el loop, se ajusta
// a BPM/tono y entra al timeline como una pista más (con deshacer). La pista
// queda guardada en el proyecto como cualquier otra, así que suena sin internet.
let libraryPanel = null;

// Color por instrumento, con la misma paleta de roles que los stems separados.
const LOOP_ROLE = { drums: 'drums', perc: 'drums', bass: 'bass', keys: 'keys', pad: 'keys', synth: 'keys', guitar: 'guitar', vocals: 'vocals' };

function barSnap(sec, mode = 'floor') {
  const barSec = (60 / bpmFloat) * beatsPerBar;
  // Tolerancia de 1/1000 de compás: el largo de una pista va redondeado a
  // muestras y puede pasarse del compás por una fracción de muestra.
  const n = mode === 'round' ? Math.round(sec / barSec)
          : mode === 'ceil' ? Math.ceil(sec / barSec - 1e-3)
          : Math.floor(sec / barSec + 1e-3);
  return Math.max(0, n) * barSec;
}

// Armado por secciones (structureBuilder.js entrega el plan). Dos fases para
// no dejar nada a medias si falla la red: 1) se prepara TODO el audio en
// memoria — una pista completa por instrumento, con silencio donde no hay
// loop —; 2) solo entonces se colocan las pistas y los marcadores, con un único
// deshacer.
async function buildStructureFromLibrary(plan) {
  const { starts, totalBars } = sectionStarts(plan.sections);
  const barSec = (60 / bpmFloat) * beatsPerBar;
  const startSec = plan.start === 'cursor' ? barSnap(engine.getCurrentSec())
                 : plan.start === 'end' ? barSnap(engine.getDurationSec(), 'ceil')
                 : 0;
  const sr = engine.getAudioContext().sampleRate;
  const totalLen = barsToSamples(totalBars, beatsPerBar, bpmFloat, sr);
  const parts = new Map();   // `${loopId}|${bars}` → AudioBuffer (un loop se reusa en varias secciones)
  const tracks = [];         // { loop, buffer }

  showToast('Armando la secuencia…', 'info');
  try {
    for (const inst of plan.instruments) {
      let out = null, firstLoop = null;
      for (let r = 0; r < plan.sections.length; r++) {
        const loop = plan.pick(r, inst);
        if (!loop) continue;
        const bars = plan.sections[r].bars;
        const key = `${loop.id}|${bars}`;
        let part = parts.get(key);
        if (!part) {
          part = await prepareLoopBuffer(loop, { totalBars: bars });
          if (part.sampleRate !== sr) part = await resampleTo(part, sr);
          parts.set(key, part);
        }
        if (!out) out = new AudioBuffer({ numberOfChannels: 2, length: totalLen, sampleRate: sr });
        const at = barsToSamples(starts[r], beatsPerBar, bpmFloat, sr);
        for (let c = 0; c < 2; c++) {
          const src = part.getChannelData(Math.min(c, part.numberOfChannels - 1));
          out.getChannelData(c).set(src.subarray(0, Math.max(0, Math.min(src.length, totalLen - at))), at);
        }
        firstLoop = firstLoop || loop;
      }
      if (out) tracks.push({ loop: firstLoop, buffer: out });
    }
  } catch (e) {
    reportLoopError(e);
    return false;
  }
  if (!tracks.length) { showToast('No hay loops elegidos para armar.', 'info'); return false; }

  const ops = [];
  for (const t of tracks) ops.push(await placeLoopBuffer(t.loop, t.buffer, startSec, { sameTrack: true }));
  const newMarkers = !plan.addMarkers ? [] : plan.sections.map((s, r) => {
    const cue = findCueById(SECTION_TYPES.find((x) => x.id === s.type)?.cue);
    return cue ? { id: `m${nextMarkerId++}`, cueId: cue.id, label: cue.label, url: cue.url, atSec: startSec + starts[r] * barSec } : null;
  }).filter(Boolean);
  const showMarkers = (on) => {
    const ids = new Set(newMarkers.map((m) => m.id));
    markers = on ? markers.filter((m) => !ids.has(m.id)).concat(newMarkers) : markers.filter((m) => !ids.has(m.id));
    redrawMarkers(); scheduleGuideSync();
  };
  showMarkers(true);
  afterLoopEdit();
  pushHistory('Armar por secciones',
    async () => { for (const op of ops.slice().reverse()) await op.undo(); showMarkers(false); afterLoopEdit(); },
    async () => { for (const op of ops) await op.redo(); showMarkers(true); afterLoopEdit(); });
  showToast(`Secuencia armada: ${plan.sections.length} secciones, ${tracks.length} instrumento${tracks.length > 1 ? 's' : ''}. Ctrl+Z para deshacer.`, 'success');
  // Uso: cada loop distinto que entró en la secuencia cuenta como "agregado".
  new Set([...parts.keys()].map((k) => k.split('|')[0])).forEach((id) => trackLoopEvent(id, 'add'));
  return true;
}

// Descarga el loop (o lo toma de la caché), lo ajusta a BPM/tono y lo repite.
// El tono se ajusta al ORIGINAL del proyecto: si hay un transpose master activo,
// appendTrackRow lleva la pista nueva al mismo tono que el resto. Lanza un Error
// con code 'plan_required' si el loop es Pro y la cuenta no.
// Loops ya ajustados (mismo loop, tempo, tono y repeticiones): volver a ponerlo es
// instantáneo. Pocas entradas: las pistas de canción completa pesan mucho en RAM.
const preparedLoops = new Map();
const PREPARED_MAX_BYTES = 120 * 1024 * 1024;   // ~120 MB: equipos modestos primero
const bufBytes = (b) => b.length * b.numberOfChannels * 4;
async function prepareLoopBuffer(loop, { repeats = 1, totalBars } = {}) {
  const fit = fitLoop(
    { loopBpm: Number(loop.bpm), loopKey: loop.musical_key, bars: loop.bars, beatsPerBar: loop.beats_per_bar },
    { bpm: bpmFloat, key: projectKey, beatsPerBar }
  );
  const key = `${loop.id}|${fit.ratio.toFixed(6)}|${fit.semitones}|${repeats}|${totalBars || ''}|${bpmFloat}`;
  const opts = { beatsPerBar: loop.beats_per_bar, projectBpm: bpmFloat, repeats, totalBars };
  // «Desde la nube»: la pista guardará solo esta referencia (no su audio).
  const cloud = getLoadSource() === 'cloud';
  const ref = cloud ? cloudRefFor(loop, fit, opts) : null;
  const hit = preparedLoops.get(key);
  if (hit) { preparedLoops.delete(key); preparedLoops.set(key, hit); hit.__lpCloud = ref; return hit; }
  const raw = await engine.decodeAudio(cloud
    ? await streamLoopAudio(loop)
    : await projectStore.fetchStem(await ensureLoopLocal(loop)));
  const buf = await renderLoop(raw, fit, opts);
  buf.__lpCloud = ref;
  if (bufBytes(buf) <= PREPARED_MAX_BYTES / 2) {
    preparedLoops.set(key, buf);
    let total = 0;
    for (const b of preparedLoops.values()) total += bufBytes(b);
    while (total > PREPARED_MAX_BYTES && preparedLoops.size > 1) {
      const k = preparedLoops.keys().next().value;
      total -= bufBytes(preparedLoops.get(k));
      preparedLoops.delete(k);
    }
  }
  return buf;
}

// Proyecto vacío + pista de canción completa (multitrack): el proyecto toma el
// tempo, compás y tono de la pista. Así las pistas entran SIN estirarse (estirar
// una pista de 4 min manteniendo el tono es lo más lento de todo el proceso).
function adoptLoopTempoIfEmpty(loop) {
  if (engine.getTracks().length || !(loop.bars > 16)) return false;
  const lb = Number(loop.bpm);
  if (!(lb >= 20 && lb <= 300)) return false;
  const bp = loop.beats_per_bar || 4, bv = loop.beat_value || 4;
  const sameTempo = Math.abs(lb - bpmFloat) < 1e-3 && bp === beatsPerBar;
  const sameKey = !loop.musical_key || loop.musical_key === projectKey || currentStemsPitch !== 0;
  if (sameTempo && sameKey) return false;
  bpm = Math.round(lb); bpmFloat = lb;
  if (bp !== beatsPerBar || bv !== beatValue) {
    beatsPerBar = bp; beatValue = bv;
    accentPattern = makeDefaultAccent(beatsPerBar);
    renderAccentChips();
  }
  const input = document.getElementById('stems-bpm');
  if (input) input.value = bpm;
  const sigSel = document.getElementById('stems-sig');
  if (sigSel) sigSel.value = `${beatsPerBar}/${beatValue}`;
  if (loop.musical_key && currentStemsPitch === 0) { projectKey = loop.musical_key; paintEffectiveKeyUI(); }
  drawRuler();
  scheduleSave();
  const shown = Math.abs(lb - Math.round(lb)) < 1e-3 ? String(Math.round(lb)) : lb.toFixed(2);
  showToast(`El proyecto toma el tempo de la canción (${shown} BPM${loop.musical_key ? ' · ' + loop.musical_key : ''}): las pistas entran sin estirarse.`, 'info');
  return true;
}

// Varias pistas de golpe: se preparan en paralelo (descarga, decodificación y
// ajuste: 2–3 a la vez según el equipo) y se colocan en orden, todas en el mismo punto.
async function addLoopsFromLibrary(loops, { atSec, repeats = 1, sameTrack = true, onEach } = {}) {
  const list = loops.filter((l) => l.tier === 'free' || proOnly('Este loop'));
  if (!list.length) return 0;
  adoptLoopTempoIfEmpty(list[0]);
  const at = atSec != null ? atSec : barSnap(engine.getCurrentSec());
  const jobs = new Array(list.length);
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const i = next++;
      const l = list[i];
      jobs[i] = prepareLoopBuffer(l, { repeats: l.bars > 16 ? 1 : repeats }).catch((e) => ({ error: e }));
      await jobs[i];
    }
  };
  // 2 a la vez (3 en equipos con 8+ núcleos): cada pista larga ocupa ~90 MB mientras se prepara.
  const par = (navigator.hardwareConcurrency || 4) >= 8 ? 3 : 2;
  const pool = Promise.all(Array.from({ length: Math.min(par, list.length) }, worker));
  let placed = 0;
  for (let i = 0; i < list.length; i++) {
    while (!jobs[i]) await new Promise((r) => setTimeout(r, 20));
    const buf = await jobs[i];
    const l = list[i];
    if (buf && buf.error) { reportLoopError(buf.error); onEach?.(l, false); continue; }
    try {
      const op = await placeLoopBuffer(l, buf, at, { sameTrack: l.bars > 16 ? false : sameTrack });
      afterLoopEdit();
      pushHistory('Agregar loop',
        async () => { await op.undo(); afterLoopEdit(); },
        async () => { await op.redo(); afterLoopEdit(); });
      trackLoopEvent(l.id, 'add');
      placed++;
      onEach?.(l, true);
    } catch (e) {
      console.warn('No se pudo agregar el loop:', e);
      onEach?.(l, false);
    }
  }
  await pool;
  return placed;
}

function reportLoopError(e) {
  if (e?.code === 'plan_required') {
    proOnly('Este loop');
    return;
  }
  console.warn('No se pudo preparar el loop:', e);
  showToast('No se pudo preparar el loop. ¿Hay internet?', 'error');
}

function findLoopTrack(instrument) {
  for (const [id, inst] of trackLoopInstrument) if (inst === instrument && trackRows.has(id)) return id;
  return null;
}

async function resampleTo(buffer, sampleRate) {
  const off = new OfflineAudioContext(buffer.numberOfChannels, Math.max(1, Math.round(buffer.duration * sampleRate)), sampleRate);
  const src = off.createBufferSource();
  src.buffer = buffer;
  src.connect(off.destination);
  src.start();
  return off.startRendering();
}

// Coloca un loop ya ajustado. Con `sameTrack`, si ya hay una pista de loops de
// ese instrumento, el loop se FUNDE en ella (loopMerge.js) en vez de crear una
// pista por loop. Con transpose master activo se crea pista nueva: fundir audio
// ya transpuesto con audio sin transponer lo desafinaría.
// Devuelve { id, undo, redo } para que el llamador arme el historial.
async function placeLoopBuffer(loop, buffer, atSec, { sameTrack = true } = {}) {
  const role = LOOP_ROLE[loop.instrument];
  let target = sameTrack && currentStemsPitch === 0 ? findLoopTrack(loop.instrument) : null;
  if (target && engine.getClipCount(target) > 1) target = null;   // cortada en fragmentos: pista nueva
  // Desde la nube: cada loop en su pista (fundirlo crearía audio nuevo que habría que guardar).
  if (buffer.__lpCloud) target = null;

  if (target) {
    const t = engine.getTracks().find(x => x.id === target);
    const prevBuf = engine.getTrackBuffer(target);
    const prev = {
      buffer: prevBuf, offset: t.offsetSec || 0,
      start: t.trimStartSec || 0, end: t.trimEndSec != null ? t.trimEndSec : prevBuf.duration,
      fadeIn: t.fadeInSec || 0, fadeOut: t.fadeOutSec || 0,
    };
    const loopBuf = buffer.sampleRate === prevBuf.sampleRate ? buffer : await resampleTo(buffer, prevBuf.sampleRate);
    const plan = planMerge({ offsetSec: prev.offset, trimStartSec: prev.start, trimEndSec: prev.end, sampleRate: prevBuf.sampleRate }, atSec, loopBuf.length);
    const channels = Math.max(prevBuf.numberOfChannels, loopBuf.numberOfChannels);
    const merged = new AudioBuffer({ numberOfChannels: channels, length: plan.length, sampleRate: prevBuf.sampleRate });
    for (let c = 0; c < channels; c++) {
      mergeChannel(merged.getChannelData(c),
        prevBuf.getChannelData(Math.min(c, prevBuf.numberOfChannels - 1)),
        loopBuf.getChannelData(Math.min(c, loopBuf.numberOfChannels - 1)), plan);
    }
    // Si la pista se recreó (deshacer/rehacer encadenados), buscarla de nuevo.
    const apply = async (buf, offset, clip) => {
      const id = trackRows.has(target) ? target : findLoopTrack(loop.instrument);
      if (!id) return;
      await setTrackBufferPersist(id, buf, offset);
      engine.setTrackTrimEnd(id, clip.end);
      engine.setTrackTrimStart(id, clip.start);
      engine.setTrackFadeIn(id, clip.fadeIn);
      engine.setTrackFadeOut(id, clip.fadeOut);
      drawTrackWaveform(id);
    };
    const mergedClip = { start: 0, end: merged.duration, fadeIn: 0, fadeOut: 0 };
    await apply(merged, plan.offsetSec, mergedClip);
    return {
      id: target,
      undo: () => apply(prev.buffer, prev.offset, prev),
      redo: () => apply(merged, plan.offsetSec, mergedClip),
    };
  }

  const spec = {
    buffer, offsetSec: atSec, kind: role || 'other', cloudRef: buffer.__lpCloud || null,
    // Con "misma pista" la pista acabará con varios loops: se nombra por instrumento.
    name: sameTrack ? instrumentLabel(loop.instrument) : loop.title,
    color: role ? STEM_ROLE_COLORS[role] : undefined,
  };
  let id = await addAudioTrackFromBuffer(spec);
  trackLoopInstrument.set(id, loop.instrument);
  return {
    get id() { return id; },
    undo: async () => { try { await removeTrackById(id); } catch (_) {} },
    redo: async () => { id = await addAudioTrackFromBuffer(spec); trackLoopInstrument.set(id, loop.instrument); },
  };
}

function afterLoopEdit() { refreshTimelineWidth(); refreshTransport(); scheduleSave(); }

async function addLoopFromLibrary(loop, { atSec, repeats = 1, sameTrack = true } = {}) {
  // El servidor también lo exige; esto evita la descarga y avisa al momento.
  if (loop.tier !== 'free' && !proOnly('Este loop')) return;
  adoptLoopTempoIfEmpty(loop);
  const at = atSec != null ? atSec : barSnap(engine.getCurrentSec());
  let buffer;
  try { buffer = await prepareLoopBuffer(loop, { repeats }); }
  catch (e) { reportLoopError(e); return; }
  try {
    const op = await placeLoopBuffer(loop, buffer, at, { sameTrack });
    afterLoopEdit();
    locateTrackRow(op.id, { scroll: true });
    pushHistory('Agregar loop',
      async () => { await op.undo(); afterLoopEdit(); },
      async () => { await op.redo(); afterLoopEdit(); });
    const bar = Math.round(at / ((60 / bpmFloat) * beatsPerBar)) + 1;
    showToast(`Loop "${loop.title}" agregado en el compás ${bar}. Ctrl+Z para deshacer.`, 'success');
    trackLoopEvent(loop.id, 'add');
  } catch (e) {
    console.warn('No se pudo agregar el loop:', e);
    showToast('No se pudo procesar el loop.', 'error');
  }
}

// ── Practicar: grabarse encima ─────────────────────────────────────
// Suena el proyecto (con la mezcla de "Practicar": sin tu instrumento, en loop
// A-B…) y se graba el micrófono. Al parar, la toma entra como pista nueva
// "Mi toma N" en su sitio exacto del timeline (takeRecorder compensa la
// latencia), para escucharte con el resto. Ctrl+Z la descarta.
//   · Con loop A-B activo, cada vuelta es una pasada: "Mi toma N · pasada k",
//     todas silenciadas menos la última, para compararlas con Solo.
//   · Opciones (▾ junto al botón o clic derecho): entrada, cuenta de entrada,
//     escucharse con audífonos y calibrar la latencia de este equipo.
const TAKE_INPUT_KEY = 'stems-take-input';
const TAKE_COUNTIN_KEY = 'stems-take-countin';
const TAKE_MONITOR_KEY = 'stems-take-monitor';
let takeSession = null;   // { rec, raf, fromSec, anchors, finishing, stopClicks, startTimer }

const readPref = (k, def) => { try { const v = localStorage.getItem(k); return v == null ? def : v; } catch (_) { return def; } };
const writePref = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
const takeInputId = () => readPref(TAKE_INPUT_KEY, '');
const takeCountIn = () => readPref(TAKE_COUNTIN_KEY, '1') === '1';
const takeMonitor = () => readPref(TAKE_MONITOR_KEY, '0') === '1';

function micErrorMessage(e) {
  if (e?.name === 'NotAllowedError') return 'LivePads no tiene permiso para usar el micrófono. Revísalo en la configuración de privacidad de Windows.';
  if (e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError') return 'No se encontró la entrada de audio. Elige otra en ▾, junto al botón de grabar.';
  return `No se pudo abrir el micrófono: ${e?.message || e}`;
}

async function openTakeMenu(x, y) {
  const inputs = await listInputs();
  const current = takeInputId();
  const calib = getCalibratedLatency(current);
  openContextMenu(x, y, [
    { sep: true, label: 'Micrófono' },
    { checked: !current, label: 'Entrada predeterminada de Windows', onSelect: () => writePref(TAKE_INPUT_KEY, '') },
    ...inputs.filter((d) => d.id && d.id !== 'default').map((d) => ({
      checked: d.id === current, label: d.label, onSelect: () => writePref(TAKE_INPUT_KEY, d.id),
    })),
    { sep: true },
    { checked: takeCountIn(), label: 'Cuenta de entrada (un compás de click)', onSelect: () => writePref(TAKE_COUNTIN_KEY, takeCountIn() ? '0' : '1') },
    { checked: takeMonitor(), label: 'Escucharme mientras grabo (con audífonos)', onSelect: () => writePref(TAKE_MONITOR_KEY, takeMonitor() ? '0' : '1') },
    { icon: '⏱', label: calib != null ? `Calibrar latencia (ahora ${Math.round(calib * 1000)} ms)` : 'Calibrar latencia de este equipo…', onSelect: () => runLatencyCalibration() },
  ]);
}

async function runLatencyCalibration() {
  if (takeSession) return;
  if (engine.isCurrentlyPlaying()) engine.pause();
  const ok = await confirmDialogAsync({
    title: 'Calibrar latencia',
    message: 'Sonarán 6 clicks por los altavoces y el micrófono los captará para medir el retraso real de tu equipo. Usa altavoces (no audífonos), sube un poco el volumen y no hagas ruido durante 4 segundos.',
    confirmLabel: 'Empezar', danger: false,
  });
  if (!ok) return;
  showToast('Midiendo… silencio unos segundos.', 'info');
  try {
    const sec = await calibrateLatency(engine.getAudioContext(), { deviceId: takeInputId() });
    setCalibratedLatency(takeInputId(), sec);
    showToast(`Latencia medida: ${Math.round(sec * 1000)} ms. Tus tomas se alinearán con esa medida.`, 'success');
  } catch (e) {
    showToast(e?.name ? micErrorMessage(e) : e.message, 'error');
  }
}

function paintTake(on) {
  const btn = document.getElementById('stems-rec');
  if (!btn) return;
  btn.classList.toggle('is-recording', on);
  btn.title = on ? 'Grabando… clic (o R, o Espacio) para terminar la toma' : 'Grabarte encima: suena el proyecto y se graba tu micrófono en una pista nueva (tecla R). Opciones en ▾.';
  if (!on) btn.style.removeProperty('--lvl');
  document.getElementById('workspace-stems')?.classList.toggle('is-recording', on);
}

function nextTakeNumber() {
  let n = 0;
  for (const t of engine.getTracks()) {
    const m = /^Mi toma (\d+)/.exec(t.name || '');
    if (m) n = Math.max(n, Number(m[1]));
  }
  return n + 1;
}

// El loop A-B volvió al inicio: nueva pasada (nueva relación reloj ↔ timeline).
function onEngineLoop() {
  if (!takeSession || takeSession.finishing || !takeSession.anchors.length) return;
  const ctx = engine.getAudioContext();
  // La música vuelve a sonar desde el inicio del loop (play programa +50 ms).
  takeSession.anchors.push({ t: ctx.currentTime, sec: engine.getCurrentSec(), startSec: engine.getLoopRegion().start });
}

async function toggleTake() {
  if (takeSession) { if (!takeSession.finishing) await finishTake(); return; }
  if (!engine.getTracks().length) { showToast('Agrega pistas antes de grabarte encima.', 'info'); return; }
  if (Math.abs(engine.getPlaybackRate() - 1) > 0.001) { showToast('Para grabarte, deja la velocidad en 1.00x.', 'info'); return; }
  const ctx = engine.getAudioContext();
  if (ctx.state === 'suspended') await ctx.resume();
  const wasPlaying = engine.isCurrentlyPlaying();
  const barSec = (60 / bpmFloat) * beatsPerBar, beatSec = 60 / bpmFloat;
  const cursor = engine.getCurrentSec();
  const loop = engine.getLoopRegion();
  const looping = loop.start != null && loop.end != null;
  // Sin reproducir: arranca un compás antes del cursor para entrar a tiempo. Con
  // loop A-B, desde el inicio del loop (la cuenta, si está activa, va antes).
  if (!wasPlaying) engine.seek(looping ? loop.start : Math.max(0, barSnap(cursor) - barSec));
  const fromSec = engine.getCurrentSec();
  let rec;
  try {
    rec = await startTake(ctx, { deviceId: takeInputId(), monitor: takeMonitor() });
  } catch (e) {
    showToast(micErrorMessage(e), 'error');
    return;
  }
  const s = takeSession = { rec, raf: 0, fromSec, anchors: [], finishing: false, stopClicks: null, startTimer: 0 };
  paintTake(true);
  const btn = document.getElementById('stems-rec');
  const meter = () => {
    if (takeSession !== s) return;
    btn?.style.setProperty('--lvl', s.rec.level().toFixed(3));
    s.raf = requestAnimationFrame(meter);
  };
  meter();

  const begin = () => {
    if (takeSession !== s || s.finishing) return;
    if (!engine.isCurrentlyPlaying()) { resumeAutoFollow(); engine.play(); }
    const anchor = { t: ctx.currentTime, sec: engine.getCurrentSec() };   // une el reloj del audio con el timeline
    s.anchors.push(anchor);
    if (wasPlaying) s.fromSec = anchor.sec;
    return anchor;
  };

  if (wasPlaying || !takeCountIn()) { begin(); return; }
  if (!looping && fromSec < barSnap(cursor) - 1e-3) {
    // Hay un compás antes: la cuenta suena encima de él, al tiempo de la música.
    const a = begin();
    s.stopClicks = playClicks(ctx, Array.from({ length: beatsPerBar }, (_, k) => a.t + (fromSec + k * beatSec - a.sec)));
  } else {
    // En el compás 1 no hay compás previo: un compás de click y luego arranca.
    const c0 = ctx.currentTime + 0.15;
    s.stopClicks = playClicks(ctx, Array.from({ length: beatsPerBar }, (_, k) => c0 + k * beatSec));
    s.startTimer = setTimeout(begin, Math.max(0, (c0 + barSec - 0.05 - ctx.currentTime) * 1000));
  }
}

async function finishTake() {
  const s = takeSession;
  if (!s || s.finishing) return;
  s.finishing = true;
  clearTimeout(s.startTimer);
  s.stopClicks?.();
  cancelAnimationFrame(s.raf);
  const ctx = engine.getAudioContext();
  const endT = ctx.currentTime;
  if (engine.isCurrentlyPlaying()) engine.pause();
  let r = null;
  try { r = await s.rec.stop(); } catch (e) { console.warn('La toma falló:', e); }
  takeSession = null;
  paintTake(false);
  applyPlayingState(engine.isCurrentlyPlaying());
  if (!r || !s.anchors.length) { showToast('La toma quedó vacía.', 'info'); return; }

  // Pasadas: cada ancla abre un tramo en tiempo de reproducción. Una muestra
  // captada en c se tocó escuchando lo que sonaba en c − latencia.
  const { buffer, firstT, latency } = r;
  const sr = buffer.sampleRate;
  const idx = (p) => Math.max(0, Math.min(buffer.length, Math.round((p + latency - firstT) * sr)));
  const passes = [];
  s.anchors.forEach((a, i) => {
    const pStart = a.t + ((i === 0 ? s.fromSec : (a.startSec ?? a.sec)) - a.sec);
    const pEnd = i + 1 < s.anchors.length ? s.anchors[i + 1].t : endT;
    const from = idx(pStart), to = idx(pEnd);
    if (to - from < 0.3 * sr) return;
    const piece = sliceBuffer(buffer, from / sr, to / sr);
    if (piece) passes.push({ buffer: piece, offsetSec: Math.max(0, a.sec + (pStart - a.t)) });
  });
  if (!passes.length) { showToast('La toma quedó vacía.', 'info'); return; }

  const n = nextTakeNumber();
  const specs = passes.map((p, k) => ({
    ...p, color: '#ff5d5d', kind: 'stem',
    name: passes.length > 1 ? `Mi toma ${n} · pasada ${k + 1}` : `Mi toma ${n}`,
  }));
  const addAll = async () => {
    const ids = [];
    for (const [k, spec] of specs.entries()) {
      const id = await addAudioTrackFromBuffer(spec);
      // Varias pasadas del mismo tramo: suena solo la última; las demás, para comparar.
      if (k < specs.length - 1) applyTrackMute(id, true);
      ids.push(id);
    }
    return ids;
  };
  let ids = await addAll();
  afterLoopEdit();
  locateTrackRow(ids[ids.length - 1], { scroll: true });
  pushHistory('Grabar toma',
    async () => { for (const id of ids) { try { await removeTrackById(id); } catch (_) {} } afterLoopEdit(); },
    async () => { ids = await addAll(); afterLoopEdit(); });
  showToast(specs.length > 1
    ? `${specs.length} pasadas grabadas (Mi toma ${n}). Suena la última; usa Solo para comparar. Ctrl+Z las descarta.`
    : `"${specs[0].name}" grabada. Dale Play para escucharte; Ctrl+Z la descarta.`, 'success');
}

// "Armar una canción en 1 minuto" (estado vacío): fija tempo y tono por los
// mismos controles de la barra (así quedan en el historial y se guardan) y
// abre "Armar por secciones" con la plantilla elegida.
async function startQuickSong(root) {
  // Antes de pedir nada: ¿hay loops con los que armarla? (si no, no se toca el proyecto)
  const usable = await libraryPanel.usableLoopCount();
  if (usable < 0) { showToast('Inicia sesión en tu cuenta de LivePads para armar canciones con la Biblioteca.', 'info'); return; }
  if (usable === 0) { showToast('La Biblioteca todavía no tiene loops que puedas usar. Vuelve pronto.', 'info'); return; }
  const bpmInput = root.querySelector('#stems-bpm');
  const keySel = root.querySelector('#stems-key');
  openQuickStart({
    bpm: bpmFloat, key: keySel?.value || '', keyOptionsHtml: keySel?.innerHTML || '<option value="">Sin tono</option>',
    onStart: ({ bpm: v, key, preset }) => {
      if (bpmInput && v !== bpm) {
        bpmInput.dispatchEvent(new Event('focus'));
        bpmInput.value = String(v);
        bpmInput.dispatchEvent(new Event('input'));
        bpmInput.dispatchEvent(new Event('change'));
      }
      if (keySel && (key || '') !== keySel.value) {
        keySel.value = key || '';
        keySel.dispatchEvent(new Event('change'));
      }
      libraryPanel.open();
      libraryPanel.openBuilder({ preset });
    },
  });
}

function wireLibrary(root) {
  // Panel lateral derecho, hermano de .stems-main dentro de .stems-shell
  // (espejo del panel de Canciones a la izquierda).
  const host = root.querySelector('.stems-shell');
  if (!host) return;
  libraryPanel = mountLibraryPanel(host, {
    getProject: () => ({ bpm: bpmFloat, key: projectKey, beatsPerBar, beatValue }),
    getTransport: () => ({ playing: engine.isCurrentlyPlaying(), sec: engine.getCurrentSec() }),
    getAudioOut: () => ({ ctx: engine.getAudioContext(), dest: engine.getMasterGain() }),
    addLoop: addLoopFromLibrary,
    canUsePro: () => hasFeature('stems'),
    requirePro: (what = 'Este loop') => proOnly(what),
    hasTracks: () => engine.getTracks().length > 0,
    addLoops: (loops, opts) => addLoopsFromLibrary(loops, opts),
    buildStructure: buildStructureFromLibrary,
    // «Probar un pack»: que suene desde el principio en cuanto se carga la base.
    play: () => { try { engine.seek(0); } catch (_) {} if (!engine.isCurrentlyPlaying()) { resumeAutoFollow(); engine.play(); } },
  });
  const btn = root.querySelector('#stems-library-toggle');
  if (btn) btn.onclick = () => libraryPanel.toggle();
  // "Probar la Biblioteca" desde «Qué hay de nuevo» (app.js).
  window.addEventListener('livepads:open-library', (e) => {
    if (e.detail && e.detail.packId) libraryPanel.openPack(e.detail.packId);
    else libraryPanel.open();
  });
  if (window.__lpOpenLibrary) { window.__lpOpenLibrary = false; libraryPanel.open(); }
  root.addEventListener('click', (e) => {
    if (e.target.closest('#stems-empty-library')) libraryPanel.open();
    if (e.target.closest('#stems-empty-quick')) startQuickSong(root);
  });
  // Con Gratis el estado vacío invita a la Biblioteca en vez de a importar.
  const paintPlan = () => root.classList.toggle('is-free-plan', !hasFeature('stems'));
  paintPlan();
  window.addEventListener('livepads:plan-changed', paintPlan);

  // Soltar un loop sobre el timeline: entra en el compás más cercano. La regla
  // (.stems-head-tl) comparte el origen horizontal con todas las pistas.
  const arrange = root.querySelector('#stems-arrange');
  const isLoopDrag = (e) => Array.from(e.dataTransfer?.types || []).includes(LOOP_DRAG_TYPE);
  arrange?.addEventListener('dragover', (e) => {
    if (!isLoopDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  arrange?.addEventListener('drop', (e) => {
    if (!isLoopDrag(e)) return;
    e.preventDefault();
    const loop = libraryPanel.getLoop(e.dataTransfer.getData(LOOP_DRAG_TYPE));
    const tl = root.querySelector('.stems-head-tl');
    if (!loop || !tl) return;
    const sec = Math.max(0, (e.clientX - tl.getBoundingClientRect().left) / PX_PER_SEC);
    // Mismo camino que el «+»: la fila del panel gira y marca «✓ Agregado».
    // Además, un aviso donde se soltó, hasta que el loop aparece en el timeline.
    const chip = document.createElement('div');
    chip.className = 'stems-drop-loading';
    chip.style.left = `${e.clientX}px`;
    chip.style.top = `${e.clientY}px`;
    chip.innerHTML = `<span class="stems-drop-spin" aria-hidden="true"></span>Cargando «${esc(loop.title)}»…`;
    document.body.appendChild(chip);
    Promise.resolve(libraryPanel.add(loop, barSnap(sec, 'round'))).finally(() => chip.remove());
  });
}

// ── Selección de un RANGO de tiempo (silenciar / fade / exportar el tramo) ──
let rangeStart = null, rangeEnd = null;
function rangeActive() { return rangeStart != null && rangeEnd != null && rangeEnd > rangeStart + 0.01; }
function clearRange() { rangeStart = rangeEnd = null; drawRange(); }

function ensureRangeOverlay() {
  let ov = document.getElementById('stems-range-overlay');
  if (!ov) {
    const inner = document.getElementById('stems-arrange-inner');
    ov = document.createElement('div');
    ov.id = 'stems-range-overlay';
    ov.className = 'stems-range-overlay';
    ov.hidden = true;
    inner?.appendChild(ov);
  }
  return ov;
}
function drawRange() {
  const ov = ensureRangeOverlay();
  if (!rangeActive()) { ov.hidden = true; updateRangeBar(); return; }
  const a = Math.min(rangeStart, rangeEnd), b = Math.max(rangeStart, rangeEnd);
  ov.hidden = false;
  ov.style.left = `${STRIP_WIDTH + a * PX_PER_SEC}px`;
  ov.style.width = `${(b - a) * PX_PER_SEC}px`;
  updateRangeBar();
}
function updateRangeBar() {
  let bar = document.getElementById('stems-range-bar');
  if (!rangeActive()) { bar?.remove(); return; }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'stems-range-bar';
    bar.className = 'stems-range-bar';
    bar.innerHTML = `<span class="srb-label"></span>
      <button data-act="silence">Silenciar</button>
      <button data-act="fadein">Fade in</button>
      <button data-act="fadeout">Fade out</button>
      <button data-act="export">Exportar tramo</button>
      <button data-act="close" class="srb-close ui-close" title="Cerrar (Esc)">×</button>`;
    document.body.appendChild(bar);
    bar.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'silence' || act === 'fadein' || act === 'fadeout') applyRange(act);
      else if (act === 'export') exportRange();
      else if (act === 'close') clearRange();
    });
  }
  const a = Math.min(rangeStart, rangeEnd), b = Math.max(rangeStart, rangeEnd);
  bar.querySelector('.srb-label').textContent = `Tramo ${formatTime(a)}–${formatTime(b)} · ${selectedTrackIds.size ? 'pistas seleccionadas' : 'todas'}`;
}

// Aplica una operación al rango en las pistas objetivo (o todas las de audio si
// no hay selección). op: 'silence' | 'fadein' | 'fadeout'. Con undo.
async function applyRange(op) {
  if (pitchApplying || !rangeActive()) return;
  const a = Math.min(rangeStart, rangeEnd), b = Math.max(rangeStart, rangeEnd);
  // Multi-selección si la hay; si no, TODAS las pistas de audio (un tramo suele
  // silenciarse/fundirse en toda la mezcla).
  const ids = selectedTrackIds.size ? [...selectedTrackIds]
    : engine.getTracks().filter(t => isEditableAudio(t)).map(t => t.id);
  const trackById = new Map(engine.getTracks().map(t => [t.id, t]));
  const ctx = engine.getAudioContext();
  const undos = [], redos = [];
  let n = 0;
  for (const id of ids) {
    const track = trackById.get(id);
    const buf = engine.getTrackBuffer(id);
    if (!track || !buf || !isEditableAudio(track)) continue;
    const O = engine.getTrackOffset(id);
    const sr = buf.sampleRate;
    // El tramo [a, b] del timeline cae en zonas distintas del buffer según dónde
    // esté cada fragmento: se calcula por fragmento.
    const segs = [];
    for (const c of engine.getClips(id)) {
      const s0 = Math.max(a, c.startSec), e0 = Math.min(b, c.endSec);
      if (e0 <= s0) continue;
      const base = O + c.shift;
      segs.push({ s: Math.max(0, Math.round((s0 - base) * sr)), e: Math.min(buf.length, Math.round((e0 - base) * sr)), base });
    }
    if (!segs.length) continue; // el rango no cae sobre esta pista
    const span = Math.max(1e-6, b - a);
    const out = ctx.createBuffer(buf.numberOfChannels, buf.length, sr);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const src = buf.getChannelData(ch), dst = out.getChannelData(ch);
      dst.set(src);
      for (const g of segs) {
        for (let i = g.s; i < g.e; i++) {
          const f = (g.base + i / sr - a) / span;   // posición dentro del tramo (0..1)
          if (op === 'silence') dst[i] = 0;
          else if (op === 'fadein') dst[i] = src[i] * f;
          else dst[i] = src[i] * (1 - f); // fadeout
        }
      }
    }
    undos.push({ id, buffer: buf });
    redos.push({ id, buffer: out });
    await setTrackBufferPersist(id, out);
    n++;
  }
  if (n) {
    scheduleSave();
    const label = op === 'silence' ? 'Silenciar tramo' : op === 'fadein' ? 'Fade in' : 'Fade out';
    pushHistory(label,
      () => { undos.forEach(s => setTrackBufferPersist(s.id, s.buffer)); scheduleSave(); },
      () => { redos.forEach(s => setTrackBufferPersist(s.id, s.buffer)); scheduleSave(); });
    showToast(`✓ ${label} en el tramo (${n} pista${n > 1 ? 's' : ''}). Ctrl+Z para deshacer.`, 'success');
  } else {
    showToast('El tramo no cae sobre ninguna pista.', 'info');
  }
}

// Exporta SOLO el tramo seleccionado de la mezcla a MP3 (reusa exportMix con
// rango). Si hay pistas seleccionadas, exporta esas; si no, toda la mezcla.
async function exportRange() {
  if (!rangeActive()) return;
  if (!proOnly('Exportar')) return;
  const a = Math.min(rangeStart, rangeEnd), b = Math.max(rangeStart, rangeEnd);
  const onlyTrackIds = selectedTrackIds.size ? [...selectedTrackIds] : null;
  const toastUi = showSepToast(`Exportando tramo ${formatTime(a)}–${formatTime(b)}`);
  try {
    const bytes = await exportMix((f, phase) => toastUi.update(Math.max(0, Math.min(1, f)), phase === 'encode' ? 'Codificando…' : 'Renderizando…'),
      { rangeStart: a, rangeEnd: b, onlyTrackIds });
    const savedPath = await window.electronAPI.stemsExportMp3({
      suggestedName: `${projectName || 'mezcla'} ${Math.round(a)}-${Math.round(b)}s`,
      buffer: bytes.buffer,
    });
    if (savedPath) toastUi.done('✓ Tramo exportado'); else toastUi.done('Cancelado');
  } catch (err) {
    console.error('Export range failed:', err);
    toastUi.error(err.message || String(err));
  }
}

// Resuelve las pistas objetivo: multi-selección si hay; si no, la enfocada.
function targetTrackIds() {
  let ids = [...selectedTrackIds];
  if (!ids.length) {
    const loc = document.querySelector('#stems-rows .stems-row.is-located');
    if (loc?.dataset.trackId) ids = [loc.dataset.trackId];
  }
  return ids;
}

// Micro-fades anti-click en los bordes nuevos de un corte/división (5 ms). Sin
// esto, el transiente abrupto del borde produce un "click" audible.
const EDGE_FADE_SEC = 0.005;
function fadeIn(buffer, sec = EDGE_FADE_SEC) {
  const n = Math.min(buffer.length, Math.round(sec * buffer.sampleRate));
  if (n <= 1) return;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const d = buffer.getChannelData(ch);
    for (let i = 0; i < n; i++) d[i] *= i / n;
  }
}
function fadeOut(buffer, sec = EDGE_FADE_SEC) {
  const n = Math.min(buffer.length, Math.round(sec * buffer.sampleRate));
  if (n <= 1) return;
  const L = buffer.length;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const d = buffer.getChannelData(ch);
    for (let i = 0; i < n; i++) d[L - 1 - i] *= i / n;
  }
}

// Aplica buffer (+ offset opcional) a una pista y lo persiste a disco. Base para
// rehacer/deshacer ediciones destructivas sin perder el cambio al recargar.
async function setTrackBufferPersist(id, buffer, offset) {
  const entry = trackRows.get(id);
  if (!entry) return;
  engine.replaceTrackBuffer(id, buffer);
  if (typeof offset === 'number') engine.setTrackOffset(id, offset);
  if (originalBuffers.has(id)) originalBuffers.set(id, buffer);
  try {
    const cur = entry.row.dataset.path;
    const savedPath = await projectStore.saveStem(id, 'edit.wav', audioBufferToWav(buffer));
    entry.row.dataset.path = savedPath || '';
    if (cur && cur !== savedPath) { try { await projectStore.removeStem(cur); } catch (_) {} }
  } catch (_) {}
  peaksCache.delete(id);
  drawTrackWaveform(id);
  refreshTimelineWidth();
  refreshTransport();
}

// Reubica una pista (fila + strip de consola + orden del engine) justo después
// de otra. Usado por "dividir" para que la mitad nueva quede pegada a su pista.
function placeTrackAfter(newId, afterId) {
  const a = trackRows.get(afterId), b = trackRows.get(newId);
  if (!a || !b) return;
  a.row.after(b.row);
  if (a.console && b.console) a.console.after(b.console);
  const order = [...document.querySelectorAll('#stems-rows .stems-row')].map(r => r.dataset.trackId);
  engine.reorderTracks(order);
}

// Normaliza la(s) pista(s) seleccionada(s): escala el audio para que el pico
// llegue a ~-0.3 dBFS. Útil tras separar con IA o crear una armonía (que pueden
// quedar bajas). Con undo.
async function normalizeSelectedTracks() {
  if (pitchApplying) return;
  const ids = targetTrackIds();
  const trackById = new Map(engine.getTracks().map(t => [t.id, t]));
  const TARGET = 0.97;
  const undos = [], redos = [];
  let n = 0;
  for (const id of ids) {
    const track = trackById.get(id);
    const buf = engine.getTrackBuffer(id);
    if (!track || !buf || !isEditableAudio(track)) continue;
    let peak = 0;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
    }
    if (peak <= 0.0001) continue;            // silencio → nada que normalizar
    const gain = TARGET / peak;
    if (gain > 0.98 && gain < 1.02) continue; // ya está al nivel → no tocar
    const ctx = engine.getAudioContext();
    const out = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const src = buf.getChannelData(ch), dst = out.getChannelData(ch);
      for (let i = 0; i < src.length; i++) dst[i] = src[i] * gain;
    }
    undos.push({ id, buffer: buf });
    redos.push({ id, buffer: out });
    await setTrackBufferPersist(id, out);
    n++;
  }
  if (n) {
    scheduleSave();
    pushHistory('Normalizar',
      () => { undos.forEach(s => setTrackBufferPersist(s.id, s.buffer)); scheduleSave(); },
      () => { redos.forEach(s => setTrackBufferPersist(s.id, s.buffer)); scheduleSave(); });
    showToast(`🔊 Normalizada${n > 1 ? 's' : ''} ${n} pista${n > 1 ? 's' : ''}.`, 'success');
  } else {
    showToast('Nada para normalizar (ya está al nivel o es silencio).', 'info');
  }
}

// Divide la(s) pista(s) en el cursor (o en `atSec`): el fragmento que suena ahí
// se parte en dos DENTRO DE LA MISMA PISTA (no destructivo). Cada fragmento se
// arrastra por separado; clic derecho sobre uno → «Borrar este fragmento».
async function splitSelectedAtPlayhead(atSec, onlyIds) {
  if (pitchApplying) return;
  const ids = onlyIds || targetTrackIds();
  if (!ids.length) { showToast('Selecciona una pista para dividir.', 'info'); return; }
  const P = typeof atSec === 'number' ? atSec : engine.getCurrentSec();
  const trackById = new Map(engine.getTracks().map(t => [t.id, t]));
  const ops = [];
  for (const id of ids) {
    const track = trackById.get(id);
    if (!trackRows.has(id) || !track || !isEditableAudio(track)) continue;
    const before = clipsSnapshot(id);
    if (!engine.splitClipAt(id, P)) continue;   // el cursor debe caer dentro de un fragmento
    ops.push({ id, before, after: clipsSnapshot(id) });
    afterClipEdit(id);
  }
  if (ops.length) {
    refreshTransport(); scheduleSave();
    pushHistory('Dividir',
      () => { for (const op of ops) restoreClips(op.id, op.before); },
      () => { for (const op of ops) restoreClips(op.id, op.after); });
    showToast(`✂️ Dividida${ops.length > 1 ? 's' : ''} ${ops.length} pista${ops.length > 1 ? 's' : ''} en el cursor. Arrastra cada fragmento; clic derecho → Borrar fragmento. Ctrl+Z deshace.`, 'success');
  } else {
    showToast('Pon el cursor DENTRO del audio de la pista para dividir.', 'info');
  }
}

// Portapapeles de pistas (snapshot de buffers + knobs).
let stemsClipboard = [];
function copySelectedTracks() {
  const ids = targetTrackIds();
  const trackById = new Map(engine.getTracks().map(t => [t.id, t]));
  stemsClipboard = [];
  for (const id of ids) {
    const track = trackById.get(id);
    const buf = engine.getTrackBuffer(id);
    if (!track || !buf || !isEditableAudio(track)) continue;
    stemsClipboard.push({ buffer: buf, name: track.name, color: track.color, offsetSec: engine.getTrackOffset(id), pan: track.pan, volume: track.volume, clips: clipsSnapshot(id) });
  }
  if (stemsClipboard.length) {
    showToast(`📋 ${stemsClipboard.length} pista${stemsClipboard.length > 1 ? 's' : ''} copiada${stemsClipboard.length > 1 ? 's' : ''}. Ctrl+V para pegar en el cursor.`, 'info');
  } else {
    showToast('Selecciona una pista de audio para copiar.', 'info');
  }
}

// Pega las pistas copiadas como pistas NUEVAS, ancladas al cursor (preservando
// la sincronía relativa entre ellas).
async function pasteTracks() {
  if (!stemsClipboard.length) { showToast('No hay nada copiado (Ctrl+C primero).', 'info'); return; }
  const P = engine.getCurrentSec();
  const minOff = Math.min(...stemsClipboard.map(c => c.offsetSec));
  const delta = P - minOff;
  const specs = stemsClipboard.map(c => ({
    buffer: c.buffer, name: `${c.name} (copia)`, color: c.color,
    offsetSec: Math.max(0, c.offsetSec + delta), pan: c.pan, volume: c.volume,
    clips: c.clips,
  }));
  let created = [];
  for (const spec of specs) created.push(await addAudioTrackFromBuffer(spec));
  if (created.length) {
    refreshTimelineWidth(); refreshTransport(); scheduleSave();
    pushHistory('Pegar',
      async () => { for (const cid of created) { try { await removeTrackById(cid); } catch (_) {} } created = []; scheduleSave(); },
      async () => { created = []; for (const spec of specs) created.push(await addAudioTrackFromBuffer(spec)); scheduleSave(); });
    showToast(`📋 ${created.length} pista${created.length > 1 ? 's' : ''} pegada${created.length > 1 ? 's' : ''}. Ctrl+Z para deshacer.`, 'success');
  }
}

// Abre el piano roll para editar las notas de una pista MIDI. Al guardar,
// actualiza las notas y re-bouncea el audio.
function openPianoRollForTrack(id) {
  const t = engine.getTracks().find(tr => tr.id === id);
  if (!t || t.kind !== 'midi') return;
  // El piano (acoplado en el editor) usa el instrumento de ESTA pista.
  setInstrumentUI(trackInstrument.get(id) || 'piano');
  openPianoRoll({
    notes: trackNotes.get(id) || [],
    bpm: bpmFloat || bpm,
    beatsPerBar,
    color: t.color || currentAccent(),
    projectKey,
    onSave: async (newNotes) => {
      trackNotes.set(id, newNotes);
      trackInstrument.set(id, getInstrument());   // adopta el instrumento elegido
      try { await rebounceMidiTrack(id); scheduleSave(); }
      catch (e) { console.error('re-bounce piano roll failed', e); toast('No se pudo re-renderizar la pista MIDI.'); }
    },
  });
}

// Snapshot completo de una pista para poder restaurarla (undo de eliminar).
function snapshotTrackForDelete(id) {
  const t = engine.getTracks().find(tr => tr.id === id);
  const entry = trackRows.get(id);
  if (!t || !entry) return null;
  return {
    id, name: t.name, kind: t.kind, color: t.color,
    pan: t.pan, volume: t.volume, muted: t.muted, soloed: t.soloed,
    offsetSec: t.offsetSec || 0,
    clips: clipsSnapshot(id),
    buffer: engine.getTrackBuffer(id),
    notes: trackNotes.get(id) ? trackNotes.get(id).slice() : null,
    instrument: trackInstrument.get(id) || null,
    loopInstrument: trackLoopInstrument.get(id) || null,
  };
}

// Re-crea una pista desde su snapshot (con su mismo id, knobs, notas y audio).
async function recreateTrack(snap) {
  if (!snap || !snap.buffer) return;
  await engine.addTrack({ id: snap.id, name: snap.name, audioBuffer: snap.buffer, kind: snap.kind, offsetSec: snap.offsetSec });
  if (snap.color) engine.setTrackColor(snap.id, snap.color);
  engine.setTrackPan(snap.id, snap.pan);
  engine.setTrackVolume(snap.id, snap.volume);
  engine.setTrackMuted(snap.id, snap.muted);
  engine.setTrackSoloed(snap.id, snap.soloed);
  if (snap.notes) trackNotes.set(snap.id, snap.notes);
  if (snap.instrument) trackInstrument.set(snap.id, snap.instrument);
  if (snap.loopInstrument) trackLoopInstrument.set(snap.id, snap.loopInstrument);
  if (snap.clips && snap.clips.length) engine.setClips(snap.id, snap.clips);
  let savedPath = '';
  try { savedPath = (await projectStore.saveStem(snap.id, 'restore.wav', audioBufferToWav(snap.buffer))) || ''; } catch (_) {}
  appendTrackRow(snap.id, savedPath);
}

// Reordena las filas + strips del DOM para que coincidan con el orden del engine.
function reorderDomToEngine() {
  const rowsHost = document.getElementById('stems-rows');
  const conHost = document.getElementById('stems-console-strips');
  for (const t of engine.getTracks()) {
    const e = trackRows.get(t.id);
    if (!e) continue;
    if (rowsHost) rowsHost.appendChild(e.row);
    if (e.console && conHost) conHost.appendChild(e.console);
  }
}

// Borra una o varias pistas CON undo (Ctrl+Z las restaura). Lo usan el ícono de
// basura de la fila, el menú de la consola y la tecla Supr.
async function deleteTracksWithUndo(ids) {
  ids = (ids || []).filter(id => trackRows.has(id));
  if (!ids.length) return;
  const order = engine.getTracks().map(t => t.id); // orden original (para restaurar)
  const snaps = ids.map(snapshotTrackForDelete).filter(Boolean);
  for (const id of ids) { selectedTrackIds.delete(id); await removeTrackById(id); }
  updateTrackSelectionUI();
  if (!snaps.length) return;
  pushHistory('Eliminar pista',
    async () => { // deshacer: re-crear en su orden original
      for (const s of snaps) await recreateTrack(s);
      engine.reorderTracks(order);
      reorderDomToEngine();
      reflectSoloHighlights();
      refreshTimelineWidth(); refreshTransport(); scheduleSave();
    },
    async () => { // rehacer: volver a borrar
      for (const s of snaps) await removeTrackById(s.id);
      refreshTimelineWidth(); refreshTransport(); scheduleSave();
    });
}

async function deleteSelectedTracks() {
  const ids = [...selectedTrackIds];
  if (!ids.length) return;
  const ok = await confirmDialogAsync({
    title: 'Eliminar pistas',
    message: `¿Eliminar ${ids.length} pista${ids.length === 1 ? '' : 's'}? Puedes deshacer con Ctrl+Z.`,
    confirmLabel: 'Eliminar', danger: true,
  });
  if (!ok) return;
  await deleteTracksWithUndo(ids);
}

function wireTrackSelection(root) {
  const rows = root.querySelector('#stems-rows');
  // Ctrl/Cmd + clic en una pista la (de)selecciona. En CAPTURA → gana antes del
  // seek y de los botones de la fila, sin disparar nada más.
  if (rows) rows.addEventListener('click', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const row = e.target.closest('.stems-row');
    if (!row || !row.dataset.trackId) return;
    e.preventDefault(); e.stopPropagation();
    toggleTrackSelection(row.dataset.trackId);
  }, true);

  // Ctrl/Cmd + clic en un canal de la CONSOLA también (de)selecciona — mismo
  // gesto en ambas vistas de la pista.
  const consoleStrips = root.querySelector('#stems-console-strips');
  if (consoleStrips) consoleStrips.addEventListener('click', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const strip = e.target.closest('.stems-console-strip');
    if (!strip || !strip.dataset.trackId) return;
    e.preventDefault(); e.stopPropagation();
    toggleTrackSelection(strip.dataset.trackId);
  }, true);

  root.querySelector('#stems-sel-del')?.addEventListener('click', deleteSelectedTracks);
  root.querySelector('#stems-sel-clear')?.addEventListener('click', clearTrackSelection);
  root.querySelector('#stems-console-selall')?.addEventListener('click', selectAllTracks);
  bindHistoryUi(root);

  document.addEventListener('keydown', (e) => {
    const ws = document.getElementById('workspace-stems');
    if (!ws || document.body.dataset.workspace !== 'stems') return;   // Stems no visible
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) return;
    // "?" abre la lista de atajos del timeline.
    if (e.key === '?') { e.preventDefault(); openShortcutsCheatSheet(); return; }
    // Ctrl/Cmd+A selecciona todas las pistas (si hay alguna cargada).
    if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A')) {
      if (!trackRows.size) return;
      e.preventDefault();
      selectAllTracks();
      return;
    }
    // Ctrl/Cmd+X → recortar el inicio (antes del cursor) de la(s) pista(s).
    // Funciona con multi-selección o con la pista enfocada (clic).
    if ((e.ctrlKey || e.metaKey) && (e.key === 'x' || e.key === 'X')) {
      if (!trackRows.size) return;
      e.preventDefault();
      cutSelectedAtPlayhead();
      return;
    }
    // Directo: Av Pág / Re Pág saltan de sección; Mayús+L repite la sección actual.
    if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); jumpSection(e.key === 'PageDown' ? 1 : -1); return; }
    if (e.shiftKey && !e.ctrlKey && !e.metaKey && (e.key === 'l' || e.key === 'L')) { e.preventDefault(); toggleSectionLoop(); return; }
    // Ctrl/Cmd+E → dividir en el cursor (la existente queda con el audio antes,
    // una pista nueva con el de después).
    if ((e.ctrlKey || e.metaKey) && (e.key === 'e' || e.key === 'E')) {
      if (!trackRows.size) return;
      e.preventDefault();
      splitSelectedAtPlayhead();
      return;
    }
    // Ctrl/Cmd+C / Ctrl/Cmd+V → copiar / pegar pistas (pega en el cursor).
    if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C')) {
      if (!trackRows.size) return;
      e.preventDefault();
      copySelectedTracks();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V')) {
      e.preventDefault();
      pasteTracks();
      return;
    }
    // R → grabarse encima (empezar / terminar la toma).
    if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!trackRows.size && !takeSession) return;
      e.preventDefault();
      toggleTake();
      return;
    }
    // Alt+S / Alt+M → solo / silenciar la(s) pista(s) enfocada(s).
    if (e.altKey && (e.key === 's' || e.key === 'S')) { e.preventDefault(); toggleStripActionFocused('solo'); return; }
    if (e.altKey && (e.key === 'm' || e.key === 'M')) { e.preventDefault(); toggleStripActionFocused('mute'); return; }
    // ← → mueven el marcador seleccionado (Shift = más fino).
    if (selectedMarkerId && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      nudgeSelectedMarker(e.key === 'ArrowRight' ? 1 : -1, e.shiftKey);
      return;
    }
    // ← → mueven la pista enfocada/seleccionada o el fragmento elegido.
    //   ← →  10 ms · Shift 1 ms · Ctrl un paso del imán (o un tiempo).
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.metaKey && !e.altKey && trackRows.size) {
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      const step = e.ctrlKey ? (snapUnitSec() || 60 / bpmFloat) : e.shiftKey ? 0.001 : 0.01;
      if (nudgeSelection(dir * step)) { e.preventDefault(); return; }
    }
    if (e.key === 'Escape' && rangeActive()) { clearRange(); return; }
    if (e.key === 'Escape' && selectedMarkerId) { setSelectedMarker(null); return; }
    // Supr / Backspace → eliminar la(s) pista(s) seleccionada(s) o, si no hay
    // multi-selección, la pista enfocada (la que clickeaste). Con confirm + undo.
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedClip && trackRows.has(selectedClip.trackId)
        && engine.getClipCount(selectedClip.trackId) > 1) {
      e.preventDefault();
      deleteClipWithUndo(selectedClip.trackId, selectedClip.clipId);
      return;
    }
    if (e.key === 'Escape' && selectedClip) { setSelectedClip(null); return; }
    // N → imán (cuantizar) encendido / apagado.
    if ((e.key === 'n' || e.key === 'N') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      setSnapEnabled(!snapEnabled);
      showToast(snapEnabled ? `Imán encendido (${snapLabel()}).` : 'Imán apagado: colocación libre.', 'info');
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      const ids = targetTrackIds();
      if (!ids.length) return;
      e.preventDefault();
      confirmDialogAsync({
        title: ids.length > 1 ? 'Eliminar pistas' : 'Eliminar pista',
        message: `¿Eliminar ${ids.length} pista${ids.length === 1 ? '' : 's'}? Puedes deshacer con Ctrl+Z.`,
        confirmLabel: 'Eliminar', danger: true,
      }).then(ok => { if (ok) deleteTracksWithUndo(ids); });
      return;
    }
    if (e.key === 'Escape' && selectedTrackIds.size) { clearTrackSelection(); }
  });
}

function panLabel(pan) {
  if (Math.abs(pan) < 0.04) return 'C';
  if (pan < 0) return `L${Math.round(Math.abs(pan) * 100)}`;
  return `R${Math.round(pan * 100)}`;
}

// Live-update the gold-fill ratio on a horizontal/vertical volume range
// input. The CSS variable --fill is read by the slider's track gradient.
function paintVolFill(input) {
  const v = parseInt(input.value, 10);
  input.style.setProperty('--fill', `${v}%`);
}
// Pan slider (-100..+100). Matches the Pads slider look: a single gold
// fill from the left edge up to the thumb position. The L/R readout text
// communicates the actual pan, the fill is purely the thumb's position.
function paintPanFill(input) {
  const v = parseInt(input.value, 10);     // -100..100
  const pct = ((v + 100) / 200) * 100;      // 0..100 thumb position
  input.style.setProperty('--fill', `${pct}%`);
}

function reflectSoloHighlights() {
  const anySoloed = engine.getTracks().some(t => t.soloed);
  for (const [id, entry] of trackRows.entries()) {
    const t = engine.getTracks().find(tr => tr.id === id);
    if (!t) continue;
    const silent = t.muted || (anySoloed && !t.soloed);
    entry.row.classList.toggle('is-silenced', silent);
  }
}

// ── Timeline + ruler + waveform ───────────────────────────────────
function projectDurationSec() {
  return Math.max(engine.getDurationSec(), 60);
}
function projectWidthPx() {
  return Math.max(MIN_TIMELINE_PX, Math.ceil(projectDurationSec() * PX_PER_SEC));
}

let waveformRedrawRAF = 0;
// coalesceWaveforms: during continuous zoom (wheel) the cheap layout (widths,
// ruler, grid, markers) runs every event for instant feedback, but the
// expensive per-track peak recompute is collapsed to once per animation
// frame at the latest zoom — keeps zooming smooth instead of jumpy.
function refreshTimelineWidth({ coalesceWaveforms = false } = {}) {
  const inner = document.getElementById('stems-arrange-inner');
  if (!inner) return;
  invalidateLaneMetrics(); // el ancho/scroll cambió → recachear en el próximo follow
  const w = projectWidthPx();
  // The ruler container, every lane, and the marker layer must all share
  // the same width so columns align vertically. The strip column adds a
  // fixed STRIP_WIDTH that lives in a sibling sticky element.
  const tl = inner.querySelector('.stems-head-tl');
  if (tl) tl.style.width = `${w}px`;
  for (const entry of trackRows.values()) {
    entry.lane.style.width = `${w}px`;
  }
  drawRuler();
  redrawMarkers();
  syncLoopRegion();
  if (rangeActive()) drawRange();
  if (coalesceWaveforms) {
    if (!waveformRedrawRAF) {
      waveformRedrawRAF = requestAnimationFrame(() => { waveformRedrawRAF = 0; redrawAllWaveforms(); });
    }
  } else {
    redrawAllWaveforms();
  }
}

function drawRuler() {
  const ruler = document.getElementById('stems-ruler');
  if (!ruler) return;
  const tg = tempoGrid();
  if (tg) { drawRulerMap(ruler, tg); drawGrid(); return; }
  const w = projectWidthPx();
  const dur = projectDurationSec();
  const barSec = (60 / bpmFloat) * beatsPerBar;
  const beatSec = 60 / bpmFloat;
  const beatsTotal = Math.ceil(dur / beatSec);

  // Con poco zoom los números no caben: se rotula cada 1, 2, 4, 8… compases
  // (al menos ~64 px entre rótulos) y se omiten las marcas de tiempo muy juntas.
  const barPx = barSec * PX_PER_SEC, beatPx = beatSec * PX_PER_SEC;
  let labelEvery = 1;
  while (barPx * labelEvery < 64 && labelEvery < 256) labelEvery *= 2;
  const showBeats = beatPx >= 6;
  let html = '';
  for (let beat = 0; beat <= beatsTotal; beat++) {
    const tSec = beat * beatSec;
    const x = tSec * PX_PER_SEC;
    if (x > w) break;
    const isBar = beat % beatsPerBar === 0;
    if (!isBar && !showBeats) continue;
    const barIdx = Math.floor(beat / beatsPerBar);
    if (isBar && barPx < 4 && barIdx % labelEvery !== 0) continue;
    html += `<div class="stems-tick ${isBar ? 'stems-tick--bar' : ''}" style="left:${x}px"></div>`;
    if (isBar && barIdx % labelEvery === 0) {
      const bar = beat / beatsPerBar + 1;
      html += `<div class="stems-tick-label" style="left:${x + 4}px">
        <span class="stems-tick-bar">${bar}.1.00</span>
        <span class="stems-tick-time">${formatBarTime(tSec)}</span>
      </div>`;
    }
  }
  // Ruler is position:absolute inset:0 inside .stems-head-tl, so width
  // is inherited from the parent — no need to set it here.
  ruler.innerHTML = html;
  drawGrid();
}

// Regla con cambios de tempo/compás: cada compás con su número y su tempo/compás al cambiar.
function drawRulerMap(ruler, g) {
  const w = projectWidthPx();
  let html = '', lastLabelX = -1e9, prev = null;
  const barSet = new Set(g.bars.map((b) => b.t));
  for (let i = 0; i < g.times.length; i++) {
    const t = g.times[i], x = t * PX_PER_SEC;
    if (x > w) break;
    const isBar = barSet.has(t);
    const nextT = g.times[i + 1];
    const beatPx = nextT != null ? (nextT - t) * PX_PER_SEC : 99;
    if (!isBar && beatPx < 6) continue;
    html += `<div class="stems-tick ${isBar ? 'stems-tick--bar' : ''}" style="left:${x}px"></div>`;
    if (isBar && x - lastLabelX >= 64) {
      const b = g.bars.find((z) => z.t === t);
      const change = !prev || prev.bpm !== b.bpm || prev.beats !== b.beats;
      html += `<div class="stems-tick-label" style="left:${x + 4}px">
        <span class="stems-tick-bar">${b.n}.1.00${change && prev ? ` · ${Math.round(b.bpm)} · ${b.beats}/${beatValue}` : ''}</span>
        <span class="stems-tick-time">${formatBarTime(t)}</span>
      </div>`;
      lastLabelX = x;
    }
    if (isBar) prev = g.bars.find((z) => z.t === t) || prev;
  }
  ruler.innerHTML = html;
}

// Beat/bar guide lines on the lanes, aligned to the ruler, so dragged
// tracks can be lined up. Implemented as CSS custom properties consumed by
// .stems-row-lane backgrounds (lanes scroll with content and sit to the
// right of the sticky strip, so the lines never overlap the controls).
function drawGrid() {
  // Con cambios de tempo/compás la rejilla uniforme no cuadraría: se oculta (la regla manda).
  if (tempoGrid()) { document.documentElement.style.setProperty('--stems-beatpx', '100000px'); document.documentElement.style.setProperty('--stems-barpx', '100000px'); return; }
  const beatPx = (60 / bpmFloat) * PX_PER_SEC;
  const barPx = beatPx * beatsPerBar;
  const root = document.documentElement.style;
  if (!isFinite(beatPx) || beatPx <= 0) {
    root.setProperty('--stems-beatpx', '100000px');
    root.setProperty('--stems-barpx', '100000px');
    return;
  }
  root.setProperty('--stems-beatpx', `${beatPx}px`);
  root.setProperty('--stems-barpx', `${barPx}px`);
}
function formatBarTime(sec) {
  const mm = Math.floor(sec / 60);
  const ss = Math.floor(sec % 60);
  const ms = Math.floor((sec - Math.floor(sec)) * 1000);
  return `${mm}:${String(ss).padStart(2, '0')}.${String(Math.floor(ms/10)).padStart(2, '0')}`;
}

function drawTrackWaveform(id) {
  const row = trackRows.get(id);
  if (!row) return;
  // Las pistas MIDI (piano) muestran sus notas en vez del waveform del audio
  // congelado. Delegamos para que todos los callers (zoom, tema, etc.) sirvan.
  const tk = engine.getTracks().find(tr => tr.id === id);
  if (tk?.kind === 'midi') { drawMidiRow(id); return; }
  const buffer = engine.getTrackBuffer(id);
  if (!buffer) return;
  const audioPx = Math.ceil(buffer.duration * PX_PER_SEC);
  // Lane spans the full project width so all rows align vertically with
  // the ruler. The canvas only covers the actual audio duration; any
  // trailing space stays empty (matching Moises / LibreTracks behaviour).
  row.lane.style.width = `${projectWidthPx()}px`;
  row.canvas.style.width = `${audioPx}px`;
  row.canvas.style.height = `${ROW_HEIGHT - 8}px`;
  // Shift the waveform horizontally by the track's timeline offset.
  const offPx = (engine.getTrackOffset(id) || 0) * PX_PER_SEC;
  row.canvas.style.transform = `translateX(${offPx}px)`;
  let peaks = peaksCache.get(id);
  if (!peaks || peaks.length / 2 !== audioPx) {
    peaks = computePeaks(buffer, audioPx);
    // Tope del cache (sesiones largas importando/cancelando proyectos): si se
    // pasa, suelta la entrada más vieja (Map itera en orden de inserción).
    if (peaksCache.size >= 200) peaksCache.delete(peaksCache.keys().next().value);
    peaksCache.set(id, peaks);
  }
  const t = tk;  // ya resuelto arriba — evita un segundo .find() O(n)
  // Per-track override wins over kind defaults; only fall back to the
  // theme accent when neither has been set.
  // En un tema plano el fondo es azul: el azul del click no se vería.
  const flat = document.documentElement.dataset.themeStyle === 'flat';
  const color = t?.color
    ? t.color
    : flat ? currentAccent()
    : t?.kind === 'click' ? 'rgba(96, 165, 250, 0.9)'
    : t?.kind === 'guide' ? 'rgba(74, 222, 128, 0.9)'
    : currentAccent();
  // La onda se pinta POR CLIP (layoutClipOverlay): el canvas de la fila queda
  // invisible, solo para dar alto a la lane (las MIDI sí lo usan).
  row.canvas.style.visibility = 'hidden';
  row.peaks = peaks; row.waveColor = color;
  layoutClipOverlay(id, { crisp: true });
}

// ── Recorte (trim) + fades por clip ──────────────────────────────────
// Overlay sobre la lane con asas estilo DAW: dos asas verticales (recorte
// inicio/fin) + dos asas en las esquinas superiores (fade in/out). La región
// recortada del buffer se atenúa con máscaras. Todo NO destructivo: solo
// cambia qué tramo del buffer suena y la envolvente (engine.setTrackTrim*/Fade*).

// Una pista puede tener VARIOS clips (fragmentos) sobre su mismo audio: al
// dividir en el cursor la pista se parte en dos fragmentos que se arrastran por
// separado dentro de la MISMA pista (sin crear pistas nuevas). Cada fragmento
// tiene su lienzo de onda (debajo de la grilla) y su caja con asas encima.
let selectedClip = null;   // { trackId, clipId } — fragmento elegido (Supr lo borra)

function afterClipEdit(id) { layoutClipOverlay(id); refreshTimelineWidth(); refreshTotalTime(); }
const clipsSnapshot = (id) => engine.getClips(id).map(c => ({
  id: c.id, shift: c.shift, trimStartSec: c.trimStartSec, trimEndSec: c.trimEndSec,
  fadeInSec: c.fadeInSec, fadeOutSec: c.fadeOutSec,
}));
function restoreClips(id, snap) {
  if (!trackRows.has(id)) return;
  engine.setClips(id, snap);
  afterClipEdit(id);
  scheduleSave();
}
// Registra en el historial el cambio de fragmentos de una pista (si lo hubo).
function pushClipsHistory(label, id, before) {
  const after = clipsSnapshot(id);
  if (JSON.stringify(after) === JSON.stringify(before)) return false;
  pushHistory(label, () => restoreClips(id, before), () => restoreClips(id, after));
  scheduleSave();
  return true;
}
function setSelectedClip(sel) {
  const prev = selectedClip;
  selectedClip = sel;
  if (prev && trackRows.has(prev.trackId)) layoutClipOverlay(prev.trackId);
  if (sel && (!prev || prev.trackId !== sel.trackId)) layoutClipOverlay(sel.trackId);
}

function createClipEl(id, clipId) {
  const row = trackRows.get(id);
  const wave = document.createElement('canvas');
  wave.className = 'stems-clip-wave';
  const box = document.createElement('div');
  box.className = 'stems-clip';
  box.dataset.clipId = clipId;
  box.innerHTML = `
    <div class="stems-clip-fade stems-clip-fade--in"></div>
    <div class="stems-clip-fade stems-clip-fade--out"></div>
    <div class="stems-clip-h stems-clip-h--trimL" data-clip="trimStart" title="Recortar inicio"></div>
    <div class="stems-clip-h stems-clip-h--trimR" data-clip="trimEnd" title="Recortar final"></div>
    <div class="stems-clip-h stems-clip-h--fadeIn" data-clip="fadeIn" title="Fade in"></div>
    <div class="stems-clip-h stems-clip-h--fadeOut" data-clip="fadeOut" title="Fade out"></div>
    <div class="stems-clip-tip" hidden></div>`;
  row.lane.appendChild(wave);
  row.lane.appendChild(box);
  const el = {
    wave, box, drawn: '',
    fadeIn: box.querySelector('.stems-clip-fade--in'),
    fadeOut: box.querySelector('.stems-clip-fade--out'),
    tip: box.querySelector('.stems-clip-tip'),
  };
  for (const kind of ['trimStart', 'trimEnd', 'fadeIn', 'fadeOut']) {
    wireClipHandle(box.querySelector(`[data-clip="${kind}"]`), id, clipId, kind);
  }
  return el;
}

// Sincroniza las cajas/lienzos con los clips del engine. `crisp` = redibujar la
// onda (si no, el lienzo se estira por CSS, p. ej. durante el zoom animado).
function layoutClipOverlay(id, { crisp = false } = {}) {
  const row = trackRows.get(id);
  if (!row) return;
  const t = engine.getTracks().find(tr => tr.id === id);
  if (!t || t.kind === 'midi') return;
  if (!row.clipEls) row.clipEls = new Map();
  const px = PX_PER_SEC;
  const multi = t.clips.length > 1;
  const live = new Set();
  for (const c of t.clips) {
    live.add(c.id);
    let el = row.clipEls.get(c.id);
    if (!el) { el = createClipEl(id, c.id); row.clipEls.set(c.id, el); }
    const left = c.startSec * px;
    const w = Math.max(2, (c.trimEndSec - c.trimStartSec) * px);
    for (const n of [el.wave, el.box]) { n.style.left = `${left}px`; n.style.width = `${w}px`; n.style.transform = ''; }
    el.box.classList.toggle('is-multi', multi);
    el.box.classList.toggle('is-picked', !!selectedClip && selectedClip.trackId === id && selectedClip.clipId === c.id);
    el.fadeIn.style.width = `${Math.min(w, c.fadeInSec * px)}px`;
    el.fadeOut.style.width = `${Math.min(w, c.fadeOutSec * px)}px`;
    const key = `${px}|${c.trimStartSec}|${c.trimEndSec}|${row.waveColor}|${ROW_HEIGHT}|${row.peaks ? row.peaks.length : 0}`;
    if (row.peaks && (crisp || !el.drawn) && el.drawn !== key) {
      const a = Math.max(0, Math.floor(c.trimStartSec * px));
      const b = Math.max(a + 1, Math.ceil(c.trimEndSec * px));
      drawWaveform(el.wave, row.peaks.slice(2 * a, 2 * b), { color: row.waveColor });
      el.drawn = key;
    }
  }
  for (const [cid, el] of row.clipEls) {
    if (!live.has(cid)) { el.wave.remove(); el.box.remove(); row.clipEls.delete(cid); }
  }
}

function clipTipText(id, clipId, kind) {
  const c = engine.getClips(id).find(k => k.id === clipId);
  if (!c) return '';
  if (kind === 'fadeIn')  return `Fade in ${c.fadeInSec.toFixed(2)}s`;
  if (kind === 'fadeOut') return `Fade out ${c.fadeOutSec.toFixed(2)}s`;
  if (kind === 'trimStart') return `Inicio ${formatTimecode(c.startSec)}`;
  return `Fin ${formatTimecode(c.endSec)}`;
}
function clipLabel(kind) {
  return kind === 'fadeIn' ? 'Fade in' : kind === 'fadeOut' ? 'Fade out'
    : kind === 'trimStart' ? 'Recortar inicio' : 'Recortar final';
}

// Ajuste de un instante del timeline al arrastrar: imán a la rejilla (si está
// activo) y, siempre, a los bordes de los otros fragmentos de la pista (a menos
// de 8 px), para poder pegar un fragmento justo donde termina el anterior.
// Alt mientras arrastras = colocación libre, sin ningún ajuste.
function edgeSnap(sec, id, exceptClipId) {
  const tol = 8 / PX_PER_SEC;
  let best = null;
  for (const c of engine.getClips(id)) {
    if (c.id === exceptClipId) continue;
    for (const edge of [c.startSec, c.endSec]) {
      const d = Math.abs(edge - sec);
      if (d <= tol && (best == null || d < Math.abs(best - sec))) best = edge;
    }
  }
  return best;
}
function snapDragTime(sec, ev, id, exceptClipId) {
  if (ev && ev.altKey) return sec;
  const edge = edgeSnap(sec, id, exceptClipId);
  return edge != null ? edge : snapTimeIfEnabled(sec);
}

function wireClipHandle(handle, id, clipId, kind) {
  if (!handle) return;
  // Un clic sobre el asa nunca debe propagar a la lane (que haría seek).
  handle.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); });
  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.stopPropagation(); e.preventDefault();   // no disparar drag de offset ni seek
    const startX = e.clientX;
    const before = clipsSnapshot(id);
    const c0 = engine.getClips(id).find(k => k.id === clipId);
    if (!c0) return;
    try { handle.setPointerCapture(e.pointerId); } catch (_) {}
    const el = trackRows.get(id)?.clipEls?.get(clipId);
    const onMove = (ev) => {
      const dSec = (ev.clientX - startX) / PX_PER_SEC;
      if (kind === 'trimStart') {
        const at = snapDragTime(c0.startSec + dSec, ev, id, clipId);
        engine.setClipTrimStart(id, clipId, c0.trimStartSec + (at - c0.startSec));
      } else if (kind === 'trimEnd') {
        const at = snapDragTime(c0.endSec + dSec, ev, id, clipId);
        engine.setClipTrimEnd(id, clipId, c0.trimEndSec + (at - c0.endSec));
      } else if (kind === 'fadeIn') engine.setClipFadeIn(id, clipId, c0.fadeInSec + dSec);
      else /* fadeOut */            engine.setClipFadeOut(id, clipId, c0.fadeOutSec - dSec); // se arrastra hacia la izq
      layoutClipOverlay(id, { crisp: kind === 'trimStart' || kind === 'trimEnd' });
      if (el?.tip) { el.tip.textContent = clipTipText(id, clipId, kind); el.tip.hidden = false; }
    };
    const onUp = (ev) => {
      try { handle.releasePointerCapture(ev.pointerId); } catch (_) {}
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      if (el?.tip) el.tip.hidden = true;
      afterClipEdit(id);
      pushClipsHistory(clipLabel(kind), id, before);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
  });
}

// Borra un fragmento (si la pista tiene más de uno). Con deshacer.
function deleteClipWithUndo(id, clipId) {
  if (engine.getClipCount(id) < 2) {
    showToast('Es el único fragmento de la pista: para quitarla entera usa «Eliminar pista».', 'info');
    return false;
  }
  const before = clipsSnapshot(id);
  if (!engine.removeClip(id, clipId)) return false;
  if (selectedClip && selectedClip.clipId === clipId) selectedClip = null;
  afterClipEdit(id);
  pushClipsHistory('Borrar fragmento', id, before);
  showToast('Fragmento borrado. Ctrl+Z para deshacer.', 'success');
  return true;
}

// Preview de SOLO LECTURA de las notas de una pista MIDI en su fila (canvas
// compacto). La edición se hace en el editor grande (piano roll): doble clic en
// la fila o el botón del strip. Aquí solo se muestra para saber qué hay.
function drawMidiRow(id) {
  const entry = trackRows.get(id);
  if (!entry) return;
  const notes = trackNotes.get(id) || [];
  const t = engine.getTracks().find(tr => tr.id === id);
  const color = t?.color || currentAccent();
  if (entry.canvas) { entry.canvas.style.display = ''; entry.canvas.style.visibility = ''; }
  let endSec = 0;
  for (const n of notes) endSec = Math.max(endSec, n.startSec + n.durationSec);
  const widthPx = Math.max(1, Math.ceil(endSec * PX_PER_SEC));
  const h = ROW_HEIGHT - 8;
  entry.lane.style.width = `${projectWidthPx()}px`;
  entry.canvas.style.width = `${widthPx}px`;
  entry.canvas.style.height = `${h}px`;
  entry.canvas.style.transform = `translateX(${(engine.getTrackOffset(id) || 0) * PX_PER_SEC}px)`;
  const cv = entry.canvas;
  cv.width = widthPx;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, widthPx, h);
  if (!notes.length) return;
  let lo = Infinity, hi = -Infinity;
  for (const n of notes) { lo = Math.min(lo, n.midi); hi = Math.max(hi, n.midi); }
  if (lo === hi) { lo -= 6; hi += 6; } else { lo -= 1; hi += 1; }
  const span = Math.max(1, hi - lo);
  const noteH = Math.max(2, Math.min(10, h / (span + 1)));
  ctx.fillStyle = color;
  for (const n of notes) {
    const x = n.startSec * PX_PER_SEC;
    const w = Math.max(2, n.durationSec * PX_PER_SEC);
    const y = h - ((n.midi - lo) / span) * (h - noteH) - noteH;
    ctx.globalAlpha = 0.5 + 0.5 * (Math.max(0, Math.min(127, n.velocity)) / 127);
    ctx.fillRect(x, y, w, noteH);
  }
  ctx.globalAlpha = 1;
}

// Read the active theme accent at draw time so waveforms inherit the
// global theme tokens. Returns a CSS colour string (rgb/hex) — drawWaveform
// passes it straight to canvas fillStyle so any valid format works.
function currentAccent() {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  return v || '#FBAE00';
}

function redrawAllWaveforms() {
  for (const id of trackRows.keys()) drawTrackWaveform(id);
}

// ── Markers ────────────────────────────────────────────────────────
// Snap-to-beat: when ON (default), marker time is rounded to the nearest
// beat at the current BPM. Visually cleaner, easier to make rhythmic
// sections line up. The toggle lives in the topbar.
// Snap configurable: 'off' | '0.25' (1/16) | '0.5' (1/8) | '1' (1/4·beat) | 'bar'.
let snapDivision = '1';     // subdivisión del imán: '0.25' | '0.5' | '1' | 'bar'
let snapEnabled = true;     // imán encendido/apagado (botón o tecla N)
const SNAP_NAMES = { '0.25': '¼ de tiempo', '0.5': '½ tiempo', '1': 'Tiempo', bar: 'Compás' };
function snapLabel() { return (SNAP_NAMES[snapDivision] || 'Tiempo').toLowerCase(); }
// Pinta el botón del imán ("Imán: Tiempo" / "Imán: Libre") y marca la opción activa.
function paintSnapUI() {
  const btn = document.getElementById('stems-snap-trigger');
  const lbl = document.getElementById('stems-snap-label');
  if (btn) btn.classList.toggle('is-on', snapEnabled);
  if (lbl) lbl.textContent = snapEnabled ? (SNAP_NAMES[snapDivision] || 'Tiempo') : 'Libre';
  const active = snapEnabled ? snapDivision : 'off';
  document.querySelectorAll('#stems-snap-pop [data-snap]').forEach((o) => {
    // snapDivision es un número (1, 0.5…) y data-snap, texto: se comparan como texto
    // (con === nunca coincidían y el menú no marcaba la opción activa).
    const on = o.dataset.snap === String(active);
    o.classList.toggle('is-on', on);
    o.setAttribute('aria-checked', on ? 'true' : 'false');
  });
}
function setSnapEnabled(on) {
  snapEnabled = !!on;
  paintSnapUI();
  scheduleSave();
}
let clickSoundId = 'cowbell';
// Loop region — ids of the two markers that bound the loop. Null when
// no loop is set. The actual numeric region is computed on toggle from
// these markers' atSec values.
let loopStartMarkerId = null;
let loopEndMarkerId = null;
let loopEnabled = false;
// Loop A-B "libre" — bounds en segundos que NO dependen de marcadores.
// Si ambos están set, ganan sobre los marcadores. Botones A / B en la
// toolbar los dropean en el tiempo actual; permite loopear cualquier
// trozo sin tener que crear marcadores permanentes para algo efímero.
let freeLoopA = null;
let freeLoopB = null;
// Velocidad de estudio (1 = normal). El motor compensa el tono, así que
// bajarla sirve para sacar solos sin que la canción cambie de tonalidad.
let playSpeed = 1;

// Cambios de tempo y de compás en marcadores (tempoChangesCore.js). null = sin cambios.
let _tgCache = { key: '', grid: null };
function tempoGrid() {
  const segs = tempoSegments(markers, bpmFloat, beatsPerBar);
  if (!hasTempoChanges(segs)) return null;
  const dur = Math.max(projectDurationSec() || 0, 30);
  const key = JSON.stringify(segs) + '|' + Math.round(dur);
  if (_tgCache.key !== key) _tgCache = { key, grid: beatGrid(segs, dur) };
  return _tgCache.grid;
}

// Tamaño del paso de snap en segundos (0 = sin snap), según snapDivision + BPM.
function snapUnitSec() {
  const beatSec = 60 / bpmFloat;
  if (!snapEnabled || snapDivision === 'off') return 0;
  if (snapDivision === 'bar') return beatSec * beatsPerBar;
  const b = parseFloat(snapDivision);
  return b > 0 ? beatSec * b : 0;
}

function snapTimeIfEnabled(sec) {
  // Con cambios de tempo/compás: al pulso (o al compás) real de la rejilla.
  const g = snapEnabled && snapDivision !== 'off' ? tempoGrid() : null;
  if (g) {
    if (snapDivision === 'bar') { let best = g.bars[0] ? g.bars[0].t : 0; for (const b of g.bars) if (Math.abs(b.t - sec) < Math.abs(best - sec)) best = b.t; return best; }
    return nearestBeat(g, sec);
  }
  const u = snapUnitSec();
  return u > 0 ? Math.round(sec / u) * u : sec;
}

function onAddMarker() {
  const sel = document.getElementById('stems-section-select');
  if (!sel) return;
  const cueId = sel.value;
  const cue = findCueById(cueId);
  if (!cue) return;
  const atSec = snapTimeIfEnabled(engine.getCurrentSec());
  const m = { id: `m${nextMarkerId++}`, cueId, label: cue.label, url: cue.url, atSec };
  markers.push(m);
  redrawMarkers();
  pushHistory('Añadir marcador',
    () => { markers = markers.filter(x => x.id !== m.id); redrawMarkers(); scheduleSave(); },
    () => { markers.push(m); redrawMarkers(); scheduleSave(); }
  );
  scheduleSave();
  scheduleGuideSync();
}

// Elimina TODOS los marcadores de un golpe (con undo). Útil tras borrar las
// pistas: los marcadores quedaban huérfanos sobre el timeline vacío.
function onClearMarkers() {
  if (!markers.length) { toast('No hay marcadores que limpiar.', 'info'); return; }
  const prev = markers.slice();
  const apply = (arr) => {
    markers = arr.slice();
    setSelectedMarker(null);
    redrawMarkers(); syncLoopRegion(); scheduleSave(); scheduleGuideSync();
  };
  apply([]);
  pushHistory('Limpiar marcadores', () => apply(prev), () => apply([]));
  toast('Marcadores eliminados (Ctrl+Z para deshacer).', 'success');
}

// Marcador "seleccionado" (clic) — para moverlo con las flechas del teclado.
let selectedMarkerId = null;
function setSelectedMarker(id) {
  selectedMarkerId = id;
  document.querySelectorAll('#stems-marker-layer .stems-marker.is-sel').forEach(el => el.classList.remove('is-sel'));
  if (id) document.querySelector(`#stems-marker-layer .stems-marker[data-marker-id="${id}"]`)?.classList.add('is-sel');
}
function nudgeSelectedMarker(dir, fine) {
  const m = markers.find(mm => mm.id === selectedMarkerId);
  if (!m) return;
  const beatSec = 60 / bpmFloat;
  const step = fine ? beatSec / 4 : (snapUnitSec() || beatSec);
  m.atSec = Math.max(0, m.atSec + dir * step);
  redrawMarkers();
  setSelectedMarker(selectedMarkerId); // re-aplica el highlight tras el redraw
  syncLoopRegion();
  scheduleSave();
  scheduleGuideSync();
}
// Dispara mute/solo de la(s) pista(s) enfocada(s) (clic en el botón real).
function toggleStripActionFocused(action) {
  for (const id of targetTrackIds()) {
    trackRows.get(id)?.console?.querySelector(`[data-action="${action}"]`)?.click();
  }
}

function removeMarker(markerId) {
  if (markerId === selectedMarkerId) selectedMarkerId = null;
  const idx = markers.findIndex(m => m.id === markerId);
  if (idx < 0) return;
  const removed = markers[idx];
  markers.splice(idx, 1);
  redrawMarkers();
  pushHistory('Eliminar marcador',
    () => { markers.splice(idx, 0, removed); redrawMarkers(); scheduleSave(); },
    () => { markers.splice(idx, 1); redrawMarkers(); scheduleSave(); }
  );
  scheduleSave();
  scheduleGuideSync();
}

function renameMarker(markerId, newLabel) {
  const m = markers.find(x => x.id === markerId);
  if (!m) return;
  const oldLabel = m.label;
  const next = String(newLabel || '').trim() || m.label;
  if (next === oldLabel) return;
  m.label = next;
  redrawMarkers();
  pushHistory('Renombrar marcador',
    () => { m.label = oldLabel; redrawMarkers(); scheduleSave(); },
    () => { m.label = next;     redrawMarkers(); scheduleSave(); }
  );
  scheduleSave();
}

// record:false during a live drag — the drag handler pushes ONE history
// entry on pointerup so the whole gesture is a single undo step.
function moveMarkerTo(markerId, atSec, { record = true } = {}) {
  const m = markers.find(x => x.id === markerId);
  if (!m) return;
  const oldSec = m.atSec;
  const newSec = snapTimeIfEnabled(Math.max(0, atSec));
  if (Math.abs(newSec - oldSec) < 0.001) return; // unchanged, skip
  m.atSec = newSec;
  // Drag path: ráfaga de moveMarkerTo a 60Hz; coalescer en RAF para que
  // el layer no se rebuilde por cada pointermove.
  scheduleMarkersRedraw();
  if (record) {
    pushHistory('Mover marcador',
      () => { m.atSec = oldSec; scheduleMarkersRedraw(); syncLoopRegion(); scheduleSave(); scheduleGuideSync(); },
      () => { m.atSec = newSec; scheduleMarkersRedraw(); syncLoopRegion(); scheduleSave(); scheduleGuideSync(); }
    );
  }
  syncLoopRegion();
  scheduleSave();
  scheduleGuideSync();
}

// Commit a finished marker drag as a single undo step (oldSec → newSec).
function commitMarkerMove(markerId, oldSec) {
  const m = markers.find(x => x.id === markerId);
  if (!m) return;
  const newSec = m.atSec;
  if (Math.abs(newSec - oldSec) < 0.001) return;
  pushHistory('Mover marcador',
    () => { m.atSec = oldSec; redrawMarkers(); syncLoopRegion(); scheduleSave(); scheduleGuideSync(); },
    () => { m.atSec = newSec; redrawMarkers(); syncLoopRegion(); scheduleSave(); scheduleGuideSync(); }
  );
}

// Tempo y/o compás desde este marcador (vacío = sin cambio). Con deshacer; la regla, la rejilla
// y el click (si ya hay pista de click, se vuelve a generar) siguen el cambio.
let _clickRegenTimer = 0;
function setMarkerTempo(markerId, patch) {
  const m = markers.find((x) => x.id === markerId);
  if (!m) return;
  const before = { bpm: m.bpm, meter: m.meter };
  const bpmV = patch.bpm !== undefined ? (Number(patch.bpm) >= 20 && Number(patch.bpm) <= 300 ? Number(patch.bpm) : undefined) : m.bpm;
  const meterV = patch.meter !== undefined ? (patch.meter || undefined) : m.meter;
  const set = (v) => {
    if (v.bpm) m.bpm = v.bpm; else delete m.bpm;
    if (v.meter) m.meter = v.meter; else delete m.meter;
    redrawMarkers(); drawRuler(); scheduleSave();
    const clickId = engine.findTrackByKind('click');
    if (clickId) { clearTimeout(_clickRegenTimer); _clickRegenTimer = setTimeout(() => regenerateClickTrack(clickId), 600); }
  };
  const after = { bpm: bpmV, meter: meterV };
  set(after);
  pushHistory('Cambio de tempo/compás', () => set(before), () => set(after));
}

function setMarkerKey(markerId, key) {
  const m = markers.find(x => x.id === markerId);
  if (!m) return;
  const oldKey = m.key || null;
  const newKey = key || null;
  if (oldKey === newKey) return;
  m.key = newKey;
  redrawMarkers();
  pushHistory('Tonalidad del marcador',
    () => { m.key = oldKey; redrawMarkers(); scheduleSave(); },
    () => { m.key = newKey; redrawMarkers(); scheduleSave(); }
  );
  scheduleSave();
}

function changeMarkerCue(markerId, cueId) {
  const cue = findCueById(cueId);
  const m = markers.find(x => x.id === markerId);
  if (!cue || !m) return;
  const prev = { cueId: m.cueId, label: m.label, url: m.url };
  m.cueId = cue.id;
  m.label = cue.label;
  m.url = cue.url;
  redrawMarkers();
  pushHistory('Cambiar tipo de marcador',
    () => { m.cueId = prev.cueId; m.label = prev.label; m.url = prev.url; redrawMarkers(); scheduleSave(); },
    () => { m.cueId = cue.id; m.label = cue.label; m.url = cue.url; redrawMarkers(); scheduleSave(); }
  );
  scheduleSave();
  scheduleGuideSync();
}

// Coalesce repeated marker redraws en un solo RAF — necesario porque
// pointermove durante el drag dispara redrawMarkers a 60+ Hz, y cada
// llamada hace un innerHTML completo del layer. Sin batching el drag
// se vuelve perceptiblemente lento con muchos marcadores.
let markersRedrawRAF = 0;
function scheduleMarkersRedraw() {
  if (markersRedrawRAF) return;
  markersRedrawRAF = requestAnimationFrame(() => {
    markersRedrawRAF = 0;
    redrawMarkers();
  });
}

function redrawMarkers() {
  const layer = document.getElementById('stems-marker-layer');
  if (!layer) return;
  // Marker layer inherits width from .stems-head-tl (parent).
  layer.innerHTML = '';
  // Capa de LÍNEAS verticales (debajo del strip izquierdo, z-index 1): se pinta
  // con offset STRIP_WIDTH para alinear con la lane, y el strip sticky la tapa.
  const lines = document.getElementById('stems-marker-lines');
  if (lines) {
    lines.innerHTML = markers.map(m => {
      const sel = (m.id === selectedMarkerId) ? ' is-sel' : '';
      return `<div class="stems-marker-line${sel}" style="left:${(STRIP_WIDTH + m.atSec * PX_PER_SEC).toFixed(2)}px"></div>`;
    }).join('');
  }
  for (const m of markers) {
    const x = m.atSec * PX_PER_SEC;
    const el = document.createElement('div');
    let role = '';
    if (m.id === loopStartMarkerId) role = ' stems-marker--loop-start';
    if (m.id === loopEndMarkerId)   role += ' stems-marker--loop-end';
    if (m.id === selectedMarkerId)  role += ' is-sel';
    el.className = 'stems-marker' + role;
    el.style.left = `${x}px`;
    el.dataset.markerId = m.id;
    // Si el marker tiene tonalidad de sección asignada, mostramos un
    // badge con la tonalidad EFECTIVA (transpuesta por el shift master).
    const effSectionKey = m.key ? transposeKey(m.key, currentStemsPitch) : null;
    el.innerHTML = `
      <span class="stems-marker-flag" title="Arrastra para mover · click derecho para opciones">${SVG_FLAG}</span>
      <span class="stems-marker-label">${escapeHtml(m.label)}</span>
      ${effSectionKey ? `<span class="stems-marker-key" title="Tonalidad de esta sección">${escapeHtml(effSectionKey)}</span>` : ''}
      ${m.bpm || m.meter ? `<span class="stems-marker-tempo" title="Desde aquí: ${m.bpm ? m.bpm + ' BPM' : ''}${m.bpm && m.meter ? ' · ' : ''}${m.meter ? 'compás ' + m.meter : ''}">${m.bpm ? '♩' + Math.round(m.bpm) : ''}${m.bpm && m.meter ? ' · ' : ''}${m.meter || ''}</span>` : ''}
      ${m.mix ? `<span class="stems-marker-scene" title="Escena de mezcla: ${escapeHtml(sceneSummary(m.mix, trackNameOf))}"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="6" y1="4" x2="6" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="18" y1="4" x2="18" y2="20"/><circle cx="6" cy="14" r="2.2" fill="currentColor"/><circle cx="12" cy="8" r="2.2" fill="currentColor"/><circle cx="18" cy="16" r="2.2" fill="currentColor"/></svg></span>` : ''}
      <button class="stems-marker-remove ui-remove" title="Quitar">×</button>
    `;
    el.querySelector('.stems-marker-remove').onclick = (e) => {
      e.stopPropagation();
      removeMarker(m.id);
    };
    // Clic en el marcador (no en ×) → seleccionarlo para moverlo con ← →.
    el.addEventListener('click', (e) => {
      if (e.target.closest('.stems-marker-remove')) return;
      setSelectedMarker(m.id);
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openMarkerMenu(e.clientX, e.clientY, m.id);
    });
    enableMarkerDrag(el, m.id);
    layer.appendChild(el);
  }
  // Las banderas A/B viven en esta misma capa, y arriba la vaciamos entera:
  // hay que repintarlas o desaparecerían con cualquier cambio de marcadores.
  redrawLoopHandles();
  // Con cambios de tempo/compás (o si se acaban de quitar), la regla depende de los marcadores.
  const tempoNow = markers.some((mm) => mm.bpm || mm.meter);
  if (tempoNow || _rulerHadTempo) drawRuler();
  _rulerHadTempo = tempoNow;
}
let _rulerHadTempo = false;

// ── Marker drag-to-reposition ────────────────────────────────────
function enableMarkerDrag(el, markerId) {
  const flag = el.querySelector('.stems-marker-flag');
  flag.style.cursor = 'grab';
  flag.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    flag.style.cursor = 'grabbing';
    const headTl = document.getElementById('stems-marker-layer');
    const tlRect = headTl.getBoundingClientRect();
    const dragStartSec = markers.find(x => x.id === markerId)?.atSec ?? 0;
    const onMove = (ev) => {
      const x = ev.clientX - tlRect.left;
      const sec = Math.max(0, x / PX_PER_SEC);
      moveMarkerTo(markerId, sec, { record: false });
    };
    const onUp = () => {
      flag.style.cursor = 'grab';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      commitMarkerMove(markerId, dragStartSec);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });
}

// Tipos de sección más comunes — los que aparecen en el grid inline del
// menú contextual de marcadores. Los menos frecuentes (vamp, breakdown,
// interludio, etc.) viven detrás de "Más tipos…" para no saturar.
const MARKER_QUICK_TYPES = [
  'intro', 'verso', 'pre-coro',
  'coro', 'puente', 'instrumental',
  'post-coro', 'solo', 'outro',
];

// ── Right-click menu for markers ────────────────────────────────
function openMarkerMenu(x, y, markerId) {
  closeMarkerMenu();
  const m = markers.find(t => t.id === markerId);
  if (!m) return;
  const isLoopA = loopStartMarkerId === markerId;
  const isLoopB = loopEndMarkerId === markerId;
  const inLoop = isLoopA || isLoopB;
  const quickCues = MARKER_QUICK_TYPES.map(id => SECTION_CUES.find(c => c.id === id)).filter(Boolean);
  const menu = document.createElement('div');
  menu.className = 'stems-context-menu stems-marker-ctx';
  menu.id = 'stems-marker-menu';
  // Grid visual de tipos en lugar del submenú anidado anterior. Tap-friendly,
  // sin necesidad de hover-for-submenu, con el tipo actual resaltado.
  menu.innerHTML = `
    <div class="smc-section-label">Cambiar tipo</div>
    <div class="smc-type-grid">
      ${quickCues.map(c => `
        <button data-cue="${c.id}" class="smc-type-btn ${m.cueId === c.id ? 'is-active' : ''}" title="${c.label}">
          <span>${c.label}</span>
        </button>
      `).join('')}
    </div>
    <button data-cmd="change" class="smc-more">Más tipos…</button>
    <div class="smc-sep"></div>
    <button data-cmd="rename">Renombrar etiqueta</button>
    <div class="smc-sep"></div>
    <div class="smc-section-label">Tonalidad de la sección</div>
    <div class="smc-key-row">
      <select class="smc-key-select" data-cmd="set-key">
        <option value="">— (usa tonalidad del proyecto)</option>
        <option value="" disabled>── Mayores ──</option>
        ${['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'].map(k => `<option value="${k}" ${m.key === k ? 'selected' : ''}>${k}</option>`).join('')}
        <option value="" disabled>── Menores ──</option>
        ${['Am','A#m','Bm','Cm','C#m','Dm','D#m','Em','Fm','F#m','Gm','G#m'].map(k => `<option value="${k}" ${m.key === k ? 'selected' : ''}>${k}</option>`).join('')}
      </select>
    </div>
    <div class="smc-sep"></div>
    <div class="smc-section-label">TEMPO Y COMPÁS DESDE AQUÍ</div>
    <div class="smc-tempo-row">
      <input type="number" class="smc-tempo-bpm" data-cmd="set-bpm" min="20" max="300" step="0.5" placeholder="${Math.round(bpmFloat)} BPM" value="${m.bpm || ''}" aria-label="BPM desde aquí">
      <select class="smc-key-select smc-tempo-meter" data-cmd="set-meter" aria-label="Compás desde aquí">
        <option value="">Compás —</option>
        ${['2/4', '3/4', '4/4', '5/4', '6/8', '7/8', '9/8', '12/8'].map((x) => `<option value="${x}" ${m.meter === x ? 'selected' : ''}>${x}</option>`).join('')}
      </select>
    </div>
    ${m.bpm || m.meter ? '<button data-cmd="tempo-clear">Quitar el cambio de tempo/compás</button>' : ''}
    <div class="smc-sep"></div>
    <div class="smc-section-label">Escena de mezcla</div>
    ${m.mix ? `<div class="smc-note">${escapeHtml(sceneSummary(m.mix, trackNameOf))}</div>
    <button data-cmd="scene-hear">Escuchar esta mezcla ahora</button>
    <button data-cmd="scene-save">Actualizar con la mezcla actual</button>
    <button data-cmd="scene-clear">Quitar escena</button>`
    : '<button data-cmd="scene-save" title="Silencia o ajusta pistas como las quieres en esta sección y guárdalo: al tocar, la mezcla cambia sola aquí">Guardar la mezcla actual en esta sección</button>'}
    <button data-cmd="scene-auto" class="${scenesAuto() ? 'is-active' : ''}">${scenesAuto() ? '✓ ' : ''}Cambiar la mezcla sola al tocar</button>
    <div class="smc-sep"></div>
    <button data-cmd="loop-start" class="${isLoopA ? 'is-active' : ''}">▎ Marcar como inicio de loop (A)</button>
    <button data-cmd="loop-end"   class="${isLoopB ? 'is-active' : ''}">▎ Marcar como fin de loop (B)</button>
    ${inLoop ? '<button data-cmd="loop-clear">Quitar de loop</button>' : ''}
    <div class="smc-sep"></div>
    <button data-cmd="delete" class="danger">Eliminar marcador</button>
  `;
  document.body.appendChild(menu);
  // Position then clamp inside viewport.
  menu.style.left = `${x}px`;
  menu.style.top  = `${y}px`;
  requestAnimationFrame(() => {
    const r = menu.getBoundingClientRect();
    if (r.right > window.innerWidth)  menu.style.left = `${window.innerWidth - r.width - 8}px`;
    if (r.bottom > window.innerHeight) menu.style.top  = `${window.innerHeight - r.height - 8}px`;
  });
  menu.querySelectorAll('[data-cue]').forEach(b => {
    b.onclick = () => { changeMarkerCue(markerId, b.dataset.cue); closeMarkerMenu(); };
  });
  const keySelInMenu = menu.querySelector('[data-cmd="set-key"]');
  if (keySelInMenu) {
    // Evita que el mousedown cierre el menú vía closeMarkerMenuOnce.
    keySelInMenu.addEventListener('mousedown', (e) => e.stopPropagation());
    keySelInMenu.onchange = () => {
      setMarkerKey(markerId, keySelInMenu.value || null);
      // No cerramos — el usuario puede querer ver cómo cambia el badge sin
      // perder el resto del menú.
    };
  }
  menu.querySelector('[data-cmd="rename"]').onclick = () => {
    closeMarkerMenu();
    // Inline rename: turn the label into a contenteditable (window.prompt
    // está deshabilitado en Electron renderer; este flujo lo reemplaza).
    const el = document.querySelector(`.stems-marker[data-marker-id="${markerId}"] .stems-marker-label`);
    if (!el) return;
    el.contentEditable = 'true';
    el.focus();
    document.getSelection().selectAllChildren(el);
    const commit = () => {
      el.contentEditable = 'false';
      renameMarker(markerId, el.textContent);
    };
    el.addEventListener('blur', commit, { once: true });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); el.blur(); }
      if (e.key === 'Escape') { el.textContent = m.label; el.blur(); }
    });
  };
  const tBpm = menu.querySelector('[data-cmd="set-bpm"]'), tMeter = menu.querySelector('[data-cmd="set-meter"]');
  [tBpm, tMeter].forEach((el) => el && el.addEventListener('mousedown', (e) => e.stopPropagation()));
  if (tBpm) tBpm.onchange = () => setMarkerTempo(markerId, { bpm: tBpm.value });
  if (tMeter) tMeter.onchange = () => setMarkerTempo(markerId, { meter: tMeter.value });
  const tClear = menu.querySelector('[data-cmd="tempo-clear"]');
  if (tClear) tClear.onclick = () => { closeMarkerMenu(); setMarkerTempo(markerId, { bpm: '', meter: '' }); };
  menu.querySelector('[data-cmd="scene-save"]').onclick = () => { closeMarkerMenu(); setMarkerScene(markerId, true); };
  const sClear = menu.querySelector('[data-cmd="scene-clear"]');
  if (sClear) sClear.onclick = () => { closeMarkerMenu(); setMarkerScene(markerId, false); };
  const sHear = menu.querySelector('[data-cmd="scene-hear"]');
  if (sHear) sHear.onclick = () => { closeMarkerMenu(); applyMixChanges(sceneChanges(engine.getTracks(), m.mix)); lastSceneId = m.id; };
  menu.querySelector('[data-cmd="scene-auto"]').onclick = () => {
    closeMarkerMenu();
    const on = !scenesAuto();
    try { localStorage.setItem(SCENES_PREF, on ? '1' : '0'); } catch (_) {}
    lastSceneId = undefined;
    showToast(on ? 'La mezcla cambia sola al pasar por los marcadores con escena.' : 'Escenas en pausa: la mezcla ya no cambia sola.', 'info');
  };
  menu.querySelector('[data-cmd="change"]').onclick = () => {
    closeMarkerMenu();
    openChangeCueMenu(x, y, markerId);
  };
  menu.querySelector('[data-cmd="loop-start"]').onclick = () => {
    closeMarkerMenu();
    loopStartMarkerId = markerId;
    syncLoopRegion();
    redrawMarkers();
    scheduleSave();
  };
  menu.querySelector('[data-cmd="loop-end"]').onclick = () => {
    closeMarkerMenu();
    loopEndMarkerId = markerId;
    syncLoopRegion();
    redrawMarkers();
    scheduleSave();
  };
  const loopClearBtn = menu.querySelector('[data-cmd="loop-clear"]');
  if (loopClearBtn) loopClearBtn.onclick = () => {
    closeMarkerMenu();
    if (loopStartMarkerId === markerId) loopStartMarkerId = null;
    if (loopEndMarkerId === markerId)   loopEndMarkerId = null;
    syncLoopRegion();
    redrawMarkers();
    scheduleSave();
  };
  menu.querySelector('[data-cmd="delete"]').onclick = () => {
    closeMarkerMenu();
    if (loopStartMarkerId === markerId) loopStartMarkerId = null;
    if (loopEndMarkerId === markerId)   loopEndMarkerId = null;
    removeMarker(markerId);
    syncLoopRegion();
  };
  document.addEventListener('mousedown', closeMarkerMenuOnce, { capture: true });
  // Sin `once`: la primera tecla (p. ej. al escribir el BPM) gastaba el aviso y Esc ya no cerraba.
  document.addEventListener('keydown', closeMarkerMenuOnEsc);
}

// ── Directo: saltar entre secciones y repetir la actual ──────────────────
// «Repetir sección» usa el bucle A-B sobre la sección donde está el cursor; al
// saltar a otra con la repetición puesta, el bucle se muda con ella.
let sectionLoopOn = false;
const sortedMarkers = () => markers.slice().sort((a, b) => a.atSec - b.atSec);
function sectionAt(sec) {
  const ms = sortedMarkers();
  let i = -1;
  for (let k = 0; k < ms.length; k++) { if (ms[k].atSec <= sec + 0.02) i = k; else break; }
  if (i < 0) return null;
  return { marker: ms[i], start: ms[i].atSec, end: ms[i + 1] ? ms[i + 1].atSec : Math.max(ms[i].atSec + 1, engine.getDurationSec()) };
}
function applySectionLoop(sec) {
  const s = sectionAt(sec);
  if (!s) return false;
  freeLoopA = s.start; freeLoopB = s.end; loopEnabled = true;
  syncLoopRegion(); redrawMarkers();
  document.getElementById('stems-loop-toggle')?.classList.toggle('is-on', true);
  return true;
}
function paintSectionLoop() {
  const b = document.getElementById('stems-sec-loop');
  if (b) { b.classList.toggle('is-on', sectionLoopOn); b.setAttribute('aria-pressed', String(sectionLoopOn)); }
}
function jumpSection(dir) {
  const ms = sortedMarkers();
  if (!ms.length) { toast('Aún no hay secciones. Añádelas con «+ Añadir» o con «Detectar secciones».'); return; }
  const t = engine.getCurrentSec();
  let target;
  if (dir > 0) target = ms.find((m) => m.atSec > t + 0.05);
  else {
    // Como en un reproductor: a más de 1 s dentro de la sección vuelve a su inicio; si no, a la anterior.
    const before = ms.filter((m) => m.atSec < t - 1);
    target = before[before.length - 1] || ms[0];
  }
  if (!target) return;                                   // ya es la última
  if (sectionLoopOn) applySectionLoop(target.atSec);     // el bucle se muda a la sección nueva
  resumeAutoFollow();
  engine.seek(target.atSec);
  refreshTransport();
}
function toggleSectionLoop() {
  if (sectionLoopOn) {
    sectionLoopOn = false;
    freeLoopA = null; freeLoopB = null; loopEnabled = false;
    syncLoopRegion(); redrawMarkers();
    document.getElementById('stems-loop-toggle')?.classList.toggle('is-on', false);
  } else {
    if (!applySectionLoop(engine.getCurrentSec())) { toast('Coloca el cursor dentro de una sección (hace falta al menos un marcador antes).'); return; }
    sectionLoopOn = true;
  }
  paintSectionLoop();
  scheduleSave();
}

function toggleLoop() {
  if (sectionLoopOn) { sectionLoopOn = false; paintSectionLoop(); }   // apagar el bucle a mano quita la repetición de sección
  loopEnabled = !loopEnabled;
  syncLoopRegion();
  redrawMarkers();
  const btn = document.getElementById('stems-loop-toggle');
  if (btn) btn.classList.toggle('is-on', loopEnabled);
  scheduleSave();
}

// Marca el selector de velocidad cuando NO está en 1× — así se ve de un
// vistazo por qué la canción suena lenta (y no parece que la app va mal).
function paintSpeed() {
  const sel = document.getElementById('stems-speed');
  if (sel) sel.closest('.stems-speed')?.classList.toggle('is-off-normal', Math.abs(playSpeed - 1) > 0.001);
}

// Devuelve los extremos del loop vigentes (A/B libres o el par de marcadores),
// o nulls si no hay. Lo usan tanto el motor como el pintado del timeline.
function currentLoopBounds() {
  if (freeLoopA != null && freeLoopB != null) {
    return { start: Math.min(freeLoopA, freeLoopB), end: Math.max(freeLoopA, freeLoopB) };
  }
  if (loopStartMarkerId && loopEndMarkerId) {
    const a = markers.find(m => m.id === loopStartMarkerId);
    const b = markers.find(m => m.id === loopEndMarkerId);
    if (a && b) return { start: Math.min(a.atSec, b.atSec), end: Math.max(a.atSec, b.atSec) };
  }
  return { start: null, end: null };
}

// Pinta las banderas A y B sobre la regla. Antes los puntos SOLO se veían
// como estado de los botones A/B de la barra: en el timeline no aparecía
// nada, así que no había forma de saber dónde habían caído. Se pintan aunque
// falte uno de los dos (marcar A y aún no B es un estado normal) y aunque el
// loop esté apagado, en cuyo caso van atenuadas.
function redrawLoopHandles() {
  const layer = document.getElementById('stems-marker-layer');
  if (!layer) return;
  layer.querySelectorAll('.stems-loop-handle').forEach(el => el.remove());
  const dim = loopEnabled ? '' : ' is-dim';
  const put = (sec, label) => {
    if (sec == null) return;
    const el = document.createElement('div');
    el.className = `stems-loop-handle stems-loop-handle--${label.toLowerCase()}${dim}`;
    el.style.left = `${sec * PX_PER_SEC}px`;
    el.title = `Punto ${label}: ${formatTime(sec)} — doble clic en el botón ${label} para quitarlo`;
    el.innerHTML = `<span class="stems-loop-handle-tag">${label}</span>`;
    layer.appendChild(el);
  };
  put(freeLoopA, 'A');
  put(freeLoopB, 'B');
}

function syncLoopRegion() {
  const overlay = document.getElementById('stems-loop-overlay');
  // Prioridad: si hay A/B "libres" definidos, ganan sobre los marcadores.
  // Eso permite loopear secciones efímeras (entre verso y coro, etc.) sin
  // ensuciar la lista de marcadores con anclas permanentes.
  const { start, end } = currentLoopBounds();
  const valid = start != null && end != null && end > start;

  if (!loopEnabled || !valid) engine.clearLoopRegion();
  else engine.setLoopRegion(start, end);

  // La banda se pinta SIEMPRE que haya rango, incluso con el loop apagado
  // (atenuada): así ves la zona que vas a repetir antes de activarlo.
  if (overlay) {
    if (!valid) {
      overlay.hidden = true;
    } else {
      overlay.hidden = false;
      overlay.classList.toggle('is-armed', !loopEnabled);
      overlay.style.left  = `${STRIP_WIDTH + start * PX_PER_SEC}px`;
      overlay.style.width = `${(end - start) * PX_PER_SEC}px`;
    }
  }
  redrawLoopHandles();
  paintLoopAbButtons();
}

// Pinta el estado visual de los botones A/B: vacío vs. activo (con el
// tiempo definido), y le pone el time como title para que se vea al
// pasar el mouse. El toggle de Loop también se sincroniza.
function paintLoopAbButtons() {
  const aBtn = document.getElementById('stems-loop-a');
  const bBtn = document.getElementById('stems-loop-b');
  const loopBtn = document.getElementById('stems-loop-toggle');
  if (aBtn) {
    aBtn.classList.toggle('is-set', freeLoopA != null);
    aBtn.title = freeLoopA != null
      ? `Punto A: ${freeLoopA.toFixed(2)}s — clic para mover al tiempo actual, doble-clic para limpiar`
      : 'Marcar punto A en el tiempo actual';
  }
  if (bBtn) {
    bBtn.classList.toggle('is-set', freeLoopB != null);
    bBtn.title = freeLoopB != null
      ? `Punto B: ${freeLoopB.toFixed(2)}s — clic para mover al tiempo actual, doble-clic para limpiar`
      : 'Marcar punto B en el tiempo actual';
  }
  if (loopBtn) loopBtn.classList.toggle('is-on', loopEnabled);
}
function closeMarkerMenuOnce(e) {
  const menu = document.getElementById('stems-marker-menu');
  if (!menu) return;
  if (menu.contains(e.target)) return;
  // Si el foco vive dentro del menú (típicamente un <select> abierto cuyo
  // dropdown nativo está fuera del DOM del menú), no cerramos — el click
  // es parte de la interacción con ese control.
  if (menu.contains(document.activeElement)) return;
  closeMarkerMenu();
}
function closeMarkerMenuOnEsc(e) {
  if (e.key === 'Escape') closeMarkerMenu();
}
function closeMarkerMenu() {
  document.getElementById('stems-marker-menu')?.remove();
  document.getElementById('stems-change-cue-menu')?.remove();
  document.removeEventListener('mousedown', closeMarkerMenuOnce, { capture: true });
  document.removeEventListener('keydown', closeMarkerMenuOnEsc);
}
function openChangeCueMenu(x, y, markerId) {
  const menu = document.createElement('div');
  menu.className = 'stems-context-menu stems-context-menu--scroll';
  menu.id = 'stems-change-cue-menu';
  menu.innerHTML = SECTION_CUES.map(c =>
    `<button data-cue="${c.id}">${c.label}</button>`
  ).join('');
  document.body.appendChild(menu);
  menu.style.left = `${x}px`;
  menu.style.top  = `${y}px`;
  requestAnimationFrame(() => {
    const r = menu.getBoundingClientRect();
    if (r.right > window.innerWidth)  menu.style.left = `${window.innerWidth - r.width - 8}px`;
    if (r.bottom > window.innerHeight) menu.style.top  = `${window.innerHeight - r.height - 8}px`;
  });
  menu.querySelectorAll('[data-cue]').forEach(b => {
    b.onclick = () => {
      changeMarkerCue(markerId, b.dataset.cue);
      closeMarkerMenu();
    };
  });
  document.addEventListener('mousedown', closeMarkerMenuOnce, { capture: true });
}

// ── Auto-detect sections ──────────────────────────────────────────
// Analyses the loaded song and drops generic markers at each structural
// change. Purely additive to the manual workflow: the markers are normal
// markers the user can rename / re-cue / move / delete, and one undo step
// reverts the whole batch. If detection finds nothing, the user just adds
// markers by hand as before.
// Con una pista GUÍA de verdad (la del multitrack: «Verse one», «Chorus»…), las secciones se
// sacan de lo que dice (reconocimiento de voz local, guideSections.js): mucho más preciso que
// adivinar por la energía. Devuelve true si se pusieron marcadores.
async function detectSectionsFromGuide(guide) {
  const btn = document.getElementById('stems-detect-sections');
  const prevHtml = btn ? btn.innerHTML : '';
  let cues = [];
  try {
    if (btn) btn.disabled = true;
    const { sectionsFromGuide } = await import('./guideSections.js');
    cues = await sectionsFromGuide(engine.getTrackBuffer(guide.id), {
      bpm: bpmFloat, beatsPerBar, timeOffset: engine.getTrackOffset(guide.id) || 0, durationSec: projectDurationSec(),
      onProgress: (f, label) => { if (btn) { btn.textContent = `${Math.round(f * 100)}%`; btn.title = label || 'Escuchando la guía…'; } },
    });
  } catch (e) {
    console.warn('Secciones desde la guía:', e);
    toast('No se pudo escuchar la guía: ' + ((e && e.message) || e) + '. Se usa el análisis del audio.', 'info');
    return false;
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = prevHtml; btn.title = 'Detectar secciones: si hay pista guía, la escucha («Verse», «Coro»…); si no, analiza la canción'; }
  }
  if (cues.length < 2) {
    toast(`La guía «${guide.name}» no anuncia las secciones con claridad: se usa el análisis del audio.`, 'info');
    return false;
  }
  if (markers.length) {
    const ok = await confirmDialogAsync({
      title: 'Reemplazar marcadores',
      message: `La guía anuncia ${cues.length} secciones (${cues.slice(0, 5).map((c) => c.label).join(', ')}${cues.length > 5 ? '…' : ''}). Esto reemplazará los marcadores actuales. ¿Continuar?`,
      confirmLabel: 'Reemplazar', danger: true,
    });
    if (!ok) return true;
  }
  const prevMarkers = markers.slice();
  const newMarkers = cues.map((c) => { const cue = findCueById(c.key) || SECTION_CUES[0]; return { id: `m${nextMarkerId++}`, cueId: cue.id, label: c.label, url: cue.url, atSec: c.atSec }; });
  markers = newMarkers;
  redrawMarkers();
  pushHistory('Secciones desde la guía',
    () => { markers = prevMarkers; redrawMarkers(); scheduleSave(); scheduleGuideSync(); },
    () => { markers = newMarkers; redrawMarkers(); scheduleSave(); scheduleGuideSync(); });
  scheduleSave();
  showToast(`Secciones desde la guía «${guide.name}»: ${cues.map((c) => c.label).join(' · ')}.`, 'success', { ttl: 9000 });
  return true;
}

async function onDetectSections() {
  const guide = realGuideTrack();
  if (guide && window.electronAPI?.guideSections && await detectSectionsFromGuide(guide)) return;
  // Mejor pista para analizar la ESTRUCTURA: la mezcla completa si está; si la
  // canción fue separada (y quizá se borró el original), caemos al instrumental
  // u otra pista de audio. Antes exigía kind==='stem' y fallaba al quedar solo
  // Voces/Instrumental.
  const tracks = engine.getTracks();
  const priority = ['stem', 'instrumental', 'other', 'drums', 'bass', 'vocals'];
  let analysis = null;
  for (const kind of priority) { analysis = tracks.find(t => t.kind === kind); if (analysis) break; }
  if (!analysis) analysis = tracks.find(t => isEditableAudio(t)); // cualquier audio editable
  if (!analysis) { toast('Sube una canción primero para detectar sus secciones.', 'warning'); return; }
  const buf = engine.getTrackBuffer(analysis.id);
  if (!buf) { toast('No se pudo leer el audio de la canción.'); return; }
  // Si hay stem de VOCES, ayuda a marcar instrumentales (tramos sin canto) y a
  // reforzar verso/coro. Si no, el detector va por energía.
  const vocalTrack = tracks.find(t => t.kind === 'vocals');
  const vocalBuffer = vocalTrack ? engine.getTrackBuffer(vocalTrack.id) : null;

  const btn = document.getElementById('stems-detect-sections');
  const prevHtml = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Analizando…'; }
  let sections = [];
  try {
    await new Promise(r => setTimeout(r, 20)); // let the button repaint first
    // Pass the precise project tempo so boundaries snap to exact bar lines.
    sections = detectSections(buf, { bpm: bpmFloat, beatsPerBar, vocalBuffer });
  } catch (e) {
    console.warn('Section detection failed:', e);
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = prevHtml; }
  }

  if (!sections.length) {
    toast('No se detectaron cambios de sección claros. Puedes añadir los marcadores a mano.', 'warning');
    return;
  }

  if (markers.length) {
    const ok = await confirmDialogAsync({
      title: 'Reemplazar marcadores',
      message: `Se detectaron ${sections.length} secciones. Esto reemplazará los marcadores actuales por los detectados. ¿Continuar?`,
      confirmLabel: 'Reemplazar', danger: true,
    });
    if (!ok) return;
  }

  // Each detected section carries a best-guess cue (Intro / Verso / Coro);
  // the user fine-tunes the names via the marker right-click menu.
  const prevMarkers = markers.slice();
  let versoN = 0, coroN = 0;
  const newMarkers = sections.map((sec) => {
    const cue = findCueById(sec.cueId) || SECTION_CUES[0];
    let label = sec.label;
    if (sec.cueId === 'verso') label = `Verso ${++versoN}`;
    else if (sec.cueId === 'coro') label = `Coro ${++coroN}`;
    return { id: `m${nextMarkerId++}`, cueId: cue.id, label, url: cue.url, atSec: sec.atSec };
  });
  markers = newMarkers;
  redrawMarkers();
  pushHistory('Detectar secciones',
    () => { markers = prevMarkers; redrawMarkers(); scheduleSave(); scheduleGuideSync(); },
    () => { markers = newMarkers; redrawMarkers(); scheduleSave(); scheduleGuideSync(); }
  );
  scheduleSave();
  scheduleGuideSync();
}

// ── Click track generator ─────────────────────────────────────────
async function onAddClickTrack() {
  const existingClickId = engine.findTrackByKind('click');
  if (existingClickId) {
    const ok = await confirmDialogAsync({
      title: 'Regenerar click',
      message: 'Ya existe una pista de click. ¿Regenerarla con el BPM actual?',
      confirmLabel: 'Regenerar', danger: false,
    });
    if (!ok) return;
    await regenerateClickTrack(existingClickId);
    return;
  }
  // Electron 33 disables window.prompt(), so we just default the duration:
  // existing-stem length if any, otherwise 4 min (typical worship song).
  // The user can regenerate later (it'll use whatever the project length is
  // by then). Simpler than maintaining a custom inline-prompt dialog.
  const hasTracks = engine.getTracks().length > 0;
  const seconds = hasTracks ? projectDurationSec() : 240;
  await createClickTrack(seconds);
}

// Smart-align the click to the loaded song: detect where the beat actually
// falls (handles intros / leading silence) and which beat is the downbeat,
// so the generated click is phase-locked to the music (like Moises). Returns
// { offsetSec, accentBeatOffset }; falls back to no shift if no song/onsets.
const stemBeatKey = (id, buf) => `stems.${id}.${Math.round(buf.duration * 10)}.${buf.length}`;
async function computeClickAlignment() {
  const tg = tempoGrid();
  if (tg) return { offsetSec: 0, accentBeatOffset: 0, tempoMap: { times: tg.times, accents: tg.accents } };
  const stem = engine.getTracks().find(t => t.kind === 'stem');
  if (!stem) return { offsetSec: 0, accentBeatOffset: 0 };
  const buf = engine.getTrackBuffer(stem.id);
  if (!buf) return { offsetSec: 0, accentBeatOffset: 0 };
  // Con el modelo de pulsos: la fase sale de los pulsos REALES y el acento del
  // primer compás que de verdad suena (no de una suposición por energía).
  try {
    const r = await analyzeBeats(buf, stemBeatKey(stem.id, buf));
    // Tempo que cambia (en vivo, sin click): el click sigue los pulsos reales.
    if (r && clickMultiplier === 1 && isVariableTempo(r.beats)) {
      return { offsetSec: 0, accentBeatOffset: 0, tempoMap: clickTimes(r.beats, r.downbeats, projectDurationSec() || buf.duration) };
    }
    if (r && r.beats.length > 8 && bpmFloat > 0) {
      const P = 60 / bpmFloat;
      let offsetSec;
      if (r.phase != null && r.bpm > 0 && Math.abs(r.bpm - bpmFloat) / bpmFloat < 0.003) {
        // Mismo tempo que el detectado: la fase del ajuste de todos los pulsos.
        offsetSec = r.phase;
      } else {
        // Otro tempo u otro nivel de pulso (p. ej. la secuencia en corcheas y el
        // modelo en negras con puntillo): la fase más repetida de los COMPASES
        // módulo P (los compases sí caen siempre en un pulso del click).
        const src = r.downbeats && r.downbeats.length > 8 ? r.downbeats : r.beats;
        const ph = src.map((b) => ((b % P) + P) % P).sort((a, b) => a - b);
        let best = ph[0], bestScore = -1;
        for (const c of ph) {
          let sc = 0;
          for (const v of ph) { const d = Math.abs(v - c); if (Math.min(d, P - d) < P * 0.08) sc++; }
          if (sc > bestScore) { bestScore = sc; best = c; }
        }
        offsetSec = best;
      }
      const db = r.downbeats && r.downbeats.length ? r.downbeats[0] : null;
      const d = db != null ? ((Math.round((db - offsetSec) / P) % beatsPerBar) + beatsPerBar) % beatsPerBar : 0;
      return { offsetSec, accentBeatOffset: (beatsPerBar - d) % beatsPerBar };
    }
  } catch (_) {}
  const a = detectBeatAlignment(buf, bpmFloat, beatsPerBar);
  return a || { offsetSec: 0, accentBeatOffset: 0 };
}

async function createClickTrack(durationSec) {
  const ctx = engine.getAudioContext();
  const { offsetSec, accentBeatOffset, tempoMap } = await computeClickAlignment();
  const buffer = await generateClickTrack({ bpm: bpmFloat * clickMultiplier, beatsPerBar, durationSec, ctx, sound: clickSoundId, accentBeatOffset, accentPattern, subdivision: clickSubdivision, tempoMap });
  const wav = audioBufferToWav(buffer);
  const id = `click-${nextTrackId++}`;
  if (tempoMap) window.showToast?.('La canción cambia de tempo: el click sigue el tempo real de la pista.', 'info');
  await engine.addTrack({ id, name: tempoMap ? 'Click (tempo variable)' : `Click ${bpm} BPM`, audioBuffer: buffer, kind: 'click', offsetSec });
  const savedPath = await projectStore.saveStem(id, `click_${bpm}bpm.wav`, wav);
  appendTrackRow(id, savedPath);
  refreshTransport();
  scheduleSave();
}

async function regenerateClickTrack(existingId) {
  const durationSec = projectDurationSec();
  const ctx = engine.getAudioContext();
  const { offsetSec, accentBeatOffset, tempoMap } = await computeClickAlignment();
  const buffer = await generateClickTrack({ bpm: bpmFloat * clickMultiplier, beatsPerBar, durationSec, ctx, sound: clickSoundId, accentBeatOffset, accentPattern, subdivision: clickSubdivision, tempoMap });
  const wav = audioBufferToWav(buffer);
  if (tempoMap) window.showToast?.('La canción cambia de tempo: el click sigue el tempo real de la pista.', 'info');
  engine.replaceTrackBuffer(existingId, buffer);
  engine.setTrackOffset(existingId, offsetSec);
  // Refresh persisted file too.
  const entry = trackRows.get(existingId);
  if (entry) {
    await projectStore.removeStem(entry.row.dataset.path);
    const savedPath = await projectStore.saveStem(existingId, `click_${bpm}bpm.wav`, wav);
    entry.row.dataset.path = savedPath;
  }
  peaksCache.delete(existingId);
  drawTrackWaveform(existingId);
  scheduleSave();
}

// ── Guide track build ─────────────────────────────────────────────
// When a guide already exists, marker edits (add/move/remove/retype)
// trigger a debounced rebuild so the guide tracks the markers without the
// user pressing "Generar Guía" again. Debounced because moveMarkerTo fires
// on every pointermove during a drag — we only rebuild once the drag settles.
// La guía que GENERA Stems (id «guide-…»). Antes se buscaba «la pista de tipo guía» y, con un
// multitrack importado, la guía REAL (Guide.wav) se reemplazaba por la sintética al mover un marcador.
const generatedGuideId = () => { const t = engine.getTracks().find((x) => x.kind === 'guide' && String(x.id).startsWith('guide-')); return t ? t.id : null; };
/** La guía de verdad del multitrack (la que dice «Verse», «Chorus»…), si la hay. */
const realGuideTrack = () => engine.getTracks().find((x) => !String(x.id).startsWith('guide-') && (x.kind === 'guide' || /(^|[^a-z])(gu[ií]a|guide|cues?)([^a-z]|$)/i.test(x.name || '')) && engine.getTrackBuffer(x.id));
let guideSyncTimer = null;
let guideSyncRunning = false;
let guideSyncDirty = false;
function scheduleGuideSync() {
  if (!generatedGuideId()) return; // nothing to keep in sync yet
  if (guideSyncTimer) clearTimeout(guideSyncTimer);
  guideSyncTimer = setTimeout(runGuideSync, 350);
}
async function runGuideSync() {
  guideSyncTimer = null;
  if (markers.length === 0) return;
  // Don't overlap with an in-flight rebuild; mark dirty and re-run after.
  if (guideSyncRunning) { guideSyncDirty = true; return; }
  guideSyncRunning = true;
  try {
    await onRebuildGuide({ silent: true });
  } finally {
    guideSyncRunning = false;
    if (guideSyncDirty) { guideSyncDirty = false; scheduleGuideSync(); }
  }
}

async function onRebuildGuide({ silent = false } = {}) {
  if (markers.length === 0) {
    if (!silent) toast('Añade al menos un marcador antes de generar la guía.', 'warning');
    return;
  }
  try {
    const durationSec = projectDurationSec();
    const ctx = engine.getAudioContext();
    const buffer = await buildGuideTrack({ markers, durationSec, sampleRate: ctx.sampleRate });
    if (!buffer) return;
    const wav = audioBufferToWav(buffer);
    const existingId = generatedGuideId();
    if (existingId) {
      engine.replaceTrackBuffer(existingId, buffer);
      const entry = trackRows.get(existingId);
      if (entry) {
        await projectStore.removeStem(entry.row.dataset.path);
        const savedPath = await projectStore.saveStem(existingId, 'guide.wav', wav);
        entry.row.dataset.path = savedPath;
      }
      peaksCache.delete(existingId);
      drawTrackWaveform(existingId);
    } else {
      const id = `guide-${nextTrackId++}`;
      await engine.addTrack({ id, name: 'Guía', audioBuffer: buffer, kind: 'guide' });
      const savedPath = await projectStore.saveStem(id, 'guide.wav', wav);
      appendTrackRow(id, savedPath);
    }
    refreshTransport();
    scheduleSave();
  } catch (e) {
    console.error('Guide build failed', e);
    if (!silent) toast('No se pudo generar la guía: ' + (e.message || e));
  }
}

// ── Transport state ───────────────────────────────────────────────
function refreshTransport() {
  const hasTracks = engine.getTracks().length > 0;
  document.getElementById('stems-play').disabled  = !hasTracks;
  document.getElementById('stems-stop').disabled  = !hasTracks;
  const recBtn = document.getElementById('stems-rec');
  if (recBtn) recBtn.disabled = !hasTracks && !takeSession;
  const exportBtn = document.getElementById('stems-export');
  if (exportBtn) exportBtn.disabled = !hasTracks;
  const exportSplitBtn = document.getElementById('stems-export-split');
  if (exportSplitBtn) exportSplitBtn.disabled = !hasTracks;
  const assignBtn = document.getElementById('stems-assign');
  if (assignBtn) assignBtn.disabled = !hasTracks;
  const saveStemsBtn = document.getElementById('stems-save-song-stems');
  if (saveStemsBtn) saveStemsBtn.disabled = !hasTracks;
  const exportTrigger = document.getElementById('stems-export-trigger');
  if (exportTrigger) exportTrigger.disabled = !hasTracks;
  refreshQuickMix();
  const count = engine.getTracks().length;
  const countText = `${count} ${count === 1 ? 'pista' : 'pistas'}`;
  const c2 = document.getElementById('stems-console-count');
  if (c2) c2.textContent = countText;
  refreshTotalTime();
}

function applyPlayingState(playing) {
  // The VU meter loop self-stops when idle; (re)start it when playback begins.
  if (playing) startMasterMeter();
  // Píldora «Seguir cursor»: solo tiene sentido mientras suena.
  { const pill = document.getElementById('stems-follow-pill'); if (pill) pill.hidden = !(playing && followPaused); }
  const playBtn  = document.getElementById('stems-play');
  const stopBtn  = document.getElementById('stems-stop');
  const pill     = document.getElementById('stems-state-pill');
  const hasTracks = engine.getTracks().length > 0;
  if (playBtn) {
    playBtn.classList.toggle('is-playing', playing);
    // El play/pausa es un solo botón que alterna icono (como el reproductor
    // de Pads): triángulo cuando está pausado, barras cuando reproduce.
    playBtn.innerHTML = playing ? SVG_PAUSE : SVG_PLAY;
    // Play stays enabled when paused so the user can resume; only the
    // empty-project case disables it.
    playBtn.disabled = !hasTracks;
  }
  if (stopBtn)  stopBtn.disabled  = !hasTracks;
  const recBtn = document.getElementById('stems-rec');
  if (recBtn) recBtn.disabled = !hasTracks && !takeSession;
  // Pausa/stop durante una toma = terminar la toma.
  if (!playing && takeSession && !takeSession.finishing) finishTake();
  const restartBtn = document.getElementById('stems-restart');
  if (restartBtn) restartBtn.disabled = !hasTracks;
  if (pill) {
    pill.textContent = playing ? 'Reproduciendo' : 'Detenido';
    pill.dataset.state = playing ? 'play' : 'stop';
  }
  // Al PARAR, volcar cualquier guardado que quedó pendiente durante el play.
  if (!playing && saveDeferred) { saveDeferred = false; scheduleSave(); }
}

function applyTimeUpdate(sec) {
  const tc = document.getElementById('stems-timecode');
  if (tc) tc.textContent = formatTimecode(sec);
  const cur = document.getElementById('stems-tb-cur');
  if (cur) cur.textContent = formatTime(sec);
  const head = document.getElementById('stems-playhead');
  if (head) head.style.transform = `translateX(${STRIP_WIDTH + sec * PX_PER_SEC}px)`;
  autoFollowPlayhead(sec);
  followScenes(sec);
}

// Refresh the total-duration readout in the transport (call when tracks
// change, since duration = the longest track).
function refreshTotalTime() {
  const total = document.getElementById('stems-tb-total');
  if (total) total.textContent = formatTime(engine.getDurationSec() || 0);
}

// ── Export ────────────────────────────────────────────────────────
async function runExport(opts = {}) {
  if (!proOnly(opts.assign ? 'Asignar la mezcla a una canción' : 'Exportar')) return;
  if (engine.isCurrentlyPlaying()) engine.stop();
  const overlay = document.getElementById('stems-export-overlay');
  const fill    = document.getElementById('stems-export-fill');
  const stageEl = document.getElementById('stems-export-stage');
  const titleEl = document.getElementById('stems-export-title');

  const isIndividual = !!opts.onlyTrackIds;
  overlay.hidden = false;
  titleEl.textContent = isIndividual ? 'Exportando pista…' : 'Renderizando mezcla…';
  stageEl.textContent = 'Preparando audio';
  fill.style.width = '0%';

  try {
    const mp3Bytes = await exportMix((progress, stage) => {
      const linear = stage === 'render' ? progress * 0.5 : 0.5 + progress * 0.5;
      fill.style.width = `${Math.round(linear * 100)}%`;
      stageEl.textContent = stage === 'render'
        ? (isIndividual ? 'Renderizando pista individual' : opts.splitGuide ? 'Renderizando: click y guía a la izquierda, banda a la derecha' : 'Renderizando mezcla con paneos y volúmenes')
        : 'Codificando a MP3';
    }, opts);

    if (opts.assign) {
      // Asignar directo a una canción (sin "Guardar como" + reimportar). Si
      // viene un destino pre-elegido (clic en el panel de setlist), no abre el
      // modal — asigna directo.
      overlay.hidden = true;
      await assignMixToSong(mp3Bytes, opts.suggestedName || projectName, opts.target);
    } else {
      titleEl.textContent = 'Guardando archivo…';
      stageEl.textContent = 'Elige dónde guardar el .mp3';
      const savedPath = await window.electronAPI.stemsExportMp3({
        suggestedName: opts.suggestedName || projectName,
        buffer: mp3Bytes.buffer
      });

      if (savedPath) {
        titleEl.textContent = 'Mezcla exportada ✓';
        stageEl.textContent = savedPath;
        setTimeout(() => { overlay.hidden = true; }, 1800);
      } else {
        overlay.hidden = true;
      }
    }
  } catch (e) {
    console.error('Stem export failed:', e);
    titleEl.textContent = 'Error al exportar';
    stageEl.textContent = e.message || String(e);
    setTimeout(() => { overlay.hidden = true; }, 3000);
  }
}

// Asigna la mezcla recién renderizada a una canción elegida (copia a la librería
// de OneDrive con nombre por contenido + persiste + recarga la Librería).
async function assignMixToSong(mp3Bytes, suggestedName, preChosen) {
  // `preChosen` = { song, slot } cuando viene del panel de setlist (clic en una
  // fila). Si no, abre el modal buscador.
  const choice = preChosen || await pickSongAndSlot();
  if (!choice) return; // cancelado
  const { song, slot } = choice;
  try {
    const url = await window.electronAPI.assignStemsMix({
      buffer: mp3Bytes.buffer,
      type: slot,
      name: suggestedName || song.title,
    });
    if (!song.audio) song.audio = {};
    song.audio[slot] = url;
    // Los marcadores de Stems pasan a la canción: Pads los muestra sobre la onda.
    if (markers.length) song.markers = markers.map(m => ({ id: m.id || ('m' + Math.random().toString(36).slice(2, 8)), label: m.label, t: Math.round(m.atSec * 10) / 10 }));
    if (window.electronAPI?.saveGiSetlist) window.electronAPI.saveGiSetlist(getSongs());
    window.dispatchEvent(new CustomEvent('livepads:songs-changed'));
    const slotLabel = slot === 'original' ? 'Original' : 'Secuencia';
    showToast(`✓ Mezcla asignada a "${song.title}" (${slotLabel}).`, 'success');
    // Refrescar el panel para que la fila muestre el nuevo badge Sec/Orig.
    const se = document.querySelector('#stems-setlist .ssl-search');
    renderSetlistPanel(se ? se.value : '');
  } catch (e) {
    showToast('No se pudo asignar: ' + (e.message || e), 'error');
  }
}

// Modal: toggle de slot (Secuencia/Original) + buscador + lista de canciones de
// la librería. Resuelve { song, slot } al elegir, o null si se cancela.
function pickSongAndSlot({ withSlot = true, title = 'Asignar mezcla a…', hint = '' } = {}) {
  return new Promise((resolve) => {
    const songs = getSongs();
    let slot = 'sequence';

    const overlay = document.createElement('div');
    overlay.className = 'stems-assign-overlay';
    overlay.innerHTML = `
      <div class="stems-assign-modal" role="dialog" aria-modal="true" aria-label="Asignar mezcla a una canción">
        <div class="sam-head">
          <span class="sam-title">${esc(title)}</span>
          <button class="sam-close ui-close" aria-label="Cerrar">&times;</button>
        </div>
        ${hint ? `<div class="sst-sub">${esc(hint)}</div>` : ''}
        <div class="sam-slot" role="group" aria-label="Slot destino" ${withSlot ? '' : 'hidden'}>
          <button class="sam-slot-btn active" data-slot="sequence">Secuencia</button>
          <button class="sam-slot-btn" data-slot="original">Original</button>
        </div>
        <input class="sam-search" type="text" placeholder="Buscar canción…" aria-label="Buscar canción">
        <div class="sam-list"></div>
      </div>`;
    document.body.appendChild(overlay);

    const modal = overlay.querySelector('.stems-assign-modal');
    const listEl = overlay.querySelector('.sam-list');
    const searchEl = overlay.querySelector('.sam-search');

    const pop = pushModal(() => done(null), modal);
    const done = (result) => {
      try { pop(); } catch (_) {}
      overlay.remove();
      resolve(result);
    };

    const renderList = (filter = '') => {
      const f = (filter || '').trim().toLowerCase();
      const rows = songs.filter(s => !f || `${s.title || ''} ${s.artist || ''}`.toLowerCase().includes(f));
      if (!rows.length) { listEl.innerHTML = `<div class="sam-empty">Sin resultados</div>`; return; }
      listEl.innerHTML = rows.map(s => {
        const has = withSlot ? (s.audio && s.audio[slot]) : getSongStems(s).length;
        const hasLabel = withSlot ? 'reemplaza' : `${has} pistas`;
        const hasTitle = withSlot ? 'Ya tiene audio en este slot — se reemplaza' : 'Ya tiene pistas separadas';
        return `<button class="sam-row" data-id="${esc(String(s.id))}">
          <span class="sam-row-title">${esc(s.title || 'Sin título')}</span>
          <span class="sam-row-meta">${esc(s.artist || '')}${s.key ? ' · ' + esc(s.key) : ''}</span>
          ${has ? `<span class="sam-row-has" title="${hasTitle}">${hasLabel}</span>` : ''}
        </button>`;
      }).join('');
    };

    renderList();
    setTimeout(() => { try { searchEl.focus(); } catch (_) {} }, 40);

    searchEl.oninput = () => renderList(searchEl.value);
    overlay.querySelector('.sam-close').onclick = () => done(null);
    overlay.onclick = (e) => { if (e.target === overlay) done(null); };
    overlay.querySelectorAll('.sam-slot-btn').forEach(b => {
      b.onclick = () => {
        slot = b.dataset.slot;
        overlay.querySelectorAll('.sam-slot-btn').forEach(x => x.classList.toggle('active', x === b));
        renderList(searchEl.value);
      };
    });
    listEl.onclick = (e) => {
      const row = e.target.closest('.sam-row');
      if (!row) return;
      const song = songs.find(s => String(s.id) === row.dataset.id);
      if (song) done({ song, slot });
    };
  });
}

// ── Panel de setlist siempre visible (destino de la mezcla) ─────────────────
// Replica la lista del servicio dentro de Stems: el usuario mezcla el
// multitrack y, de un clic en una canción, le asigna la mezcla al slot elegido
// (Secuencia u Original) sin pasar por el modal.
let setlistPanelSlot = 'all';   // 'all' | 'sequence' | 'original'
let setlistSearch = null;   // buscador del panel de Canciones (ui/searchBox.js)
let setlistOnlyLib = false;     // filtro «solo las que tienen pistas en la Biblioteca»

// ── Canciones ↔ packs de la Biblioteca ──
// La mayoría de los packs son canciones del repertorio: se emparejan por título
// (sin acentos, signos ni «(Live)»/«- Versión…») y, si los dos lo tienen, por artista.
let libPackIndex = null;        // Map título normalizado → [pack]
let libPackLoading = null;
const libNorm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s[-–—|:]\s.*$/, ' ')
  .replace(/[^a-z0-9]+/g, ' ').trim();
function loadLibraryPackIndex() {
  if (libPackIndex || libPackLoading) return;
  libPackLoading = listLibraryPacks().then((packs) => {
    const idx = new Map();
    for (const p of packs || []) {
      const k = libNorm(p.title);
      if (!k) continue;
      if (!idx.has(k)) idx.set(k, []);
      idx.get(k).push(p);
    }
    libPackIndex = idx;
    if (idx.size) {
      const se = document.querySelector('#stems-setlist .ssl-search');
      renderSetlistPanel(se ? se.value : '');
    }
  }).catch(() => {}).finally(() => { libPackLoading = null; });
}
function libraryPackFor(song) {
  if (!libPackIndex || !libPackIndex.size) return null;
  const cands = libPackIndex.get(libNorm(song.title));
  if (!cands) return null;
  const a = libNorm(song.artist);
  if (!a) return cands[0];
  return cands.find((p) => { const pa = libNorm(p.artist); return !pa || pa.includes(a) || a.includes(pa); }) || null;
}

// Tono de acento estable por canción — mismo hash que songCard.js para que la
// barrita de color coincida con la del setlist principal.
function ssAccentHue(song) {
  const s = String(song.id || song.title || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 360;
}

function ssCoverHtml(song) {
  const hue = ssAccentHue(song);
  if (song.cover) {
    return `<span class="ssl-cover" style="--song-accent:hsl(${hue} 60% 55%)"><img src="${esc(song.cover)}" alt="" loading="lazy"></span>`;
  }
  const initial = esc(((/[\p{L}\p{N}]/u.exec(String(song.title || '')) || ['?'])[0]).toUpperCase());
  return `<span class="ssl-cover no-cover" style="--song-accent:hsl(${hue} 60% 55%);--song-tint:hsl(${hue} 40% 24%)"><span class="ssl-cover-fallback">${initial}</span></span>`;
}

function renderSetlistPanel(filter = '') {
  const listEl = document.getElementById('stems-setlist-list');
  if (!listEl) return;
  const all = getSongs();
  // Contador del riel colapsado (total de canciones en la librería).
  const countEl = document.getElementById('stems-setlist-count');
  if (countEl) countEl.textContent = String(all.length);
  const f = (filter || '').trim().toLowerCase();
  const slotKey = setlistPanelSlot;                          // 'all' | 'sequence' | 'original'
  const isSlot = slotKey === 'sequence' || slotKey === 'original';   // hay slot destino activo
  const slotLabel = slotKey === 'original' ? 'Original' : 'Secuencia';
  // SIEMPRE se muestran todas las canciones (solo se filtra por la búsqueda).
  // En modo Secuencia/Original el toggle define el slot destino del clic; las
  // que YA tienen ese slot se atenúan (no se ocultan) para distinguir de un
  // vistazo lo pendiente, sin que los botones queden inútiles al completar todo.
  loadLibraryPackIndex();
  const libFilterBtn = document.getElementById('stems-setlist-libfilter');
  if (libFilterBtn) {
    libFilterBtn.classList.toggle('is-on', setlistOnlyLib);
    libFilterBtn.hidden = !(libPackIndex && libPackIndex.size);
  }
  // Mismo buscador que la Librería de Pads: título, artista, etiquetas y letra + filtros (tono:, bpm:, tiene:…).
  const q = parseQuery(f);
  const hits = new Map();
  const songs = all
    .filter(s => { if (!f) return true; const h = matchSong(s, q); if (h) hits.set(s, h); return !!h; })
    .filter(s => !setlistOnlyLib || libraryPackFor(s))
    // «Secuencia» / «Original»: solo las canciones que tienen ese audio (antes era el destino
    // de «asignar la mezcla» y escondía justo esa etiqueta: parecía mostrar lo contrario).
    .filter(s => !isSlot || !!(s.audio && s.audio[slotKey]))
    .sort((a, b) => (q.words.length ? (hits.get(b)?.score || 0) - (hits.get(a)?.score || 0) : 0)
      || (a.title || '').localeCompare(b.title || '', 'es', { sensitivity: 'base' }));
  setlistSearch?.setCount(f || setlistOnlyLib || isSlot ? `${songs.length} ${songs.length === 1 ? 'canción' : 'canciones'}` : '');

  const hintEl = document.querySelector('#stems-setlist .ssl-hint');
  if (hintEl) {
    hintEl.textContent = isSlot
      ? `Solo las canciones con ${slotLabel}. Clic para cargarla en el timeline · ⋯ para asignar audio.`
      : 'Toca una canción para cargarla en el timeline · botón ⋯ para asignarle audio.';
  }

  if (!songs.length) {
    listEl.innerHTML = `<div class="ssl-empty">${!all.length ? 'Tu librería está vacía' : isSlot && !f && !setlistOnlyLib ? `Ninguna canción tiene ${slotLabel} todavía` : setlistOnlyLib ? 'Ninguna canción con estos filtros tiene pistas en la Biblioteca' : 'Sin resultados'}</div>`;
    return;
  }
  listEl.innerHTML = songs.map(s => {
    const hasSeq = !!(s.audio && s.audio.sequence);
    const hasOrig = !!(s.audio && s.audio.original);
    const isDone = false;
    // Badges de estado (verde = Secuencia, ámbar = Original). En modo de slot, el
    // del slot activo no se muestra como badge: lo reemplaza el check ✓ a la
    // derecha, que lee en positivo ("ya la tiene") sin parecer deshabilitada.
    const showSeqBadge  = hasSeq;
    const showOrigBadge = hasOrig;
    const nStems = getSongStems(s).length;
    const libPack = libraryPackFor(s);
    const badges =
      `${libPack ? `<span class="ssl-tag lib" role="button" data-act="lib-pack" data-pack="${esc(libPack.id)}" title="Tiene las pistas por separado en la Biblioteca («${esc(libPack.title)}») · clic para abrirlas">Biblioteca</span>` : ''}` +
      `${showSeqBadge  ? '<span class="ssl-tag seq" title="Ya tiene Secuencia asignada">Sec</span>' : ''}` +
      `${showOrigBadge ? '<span class="ssl-tag orig" title="Ya tiene Original asignado">Orig</span>' : ''}` +
      `${nStems ? `<span class="ssl-tag stems" title="${nStems} pistas separadas para practicar">Pistas·${nStems}</span>` : ''}`;
    const check = isDone
      ? `<span class="ssl-check ${slotKey === 'original' ? 'orig' : 'seq'}" title="Ya tiene ${slotLabel} — clic para reemplazar">✓</span>`
      : '';
    // Misma estructura que el setlist de Pads: título / artista / tono·BPM·género.
    const music = [s.key || '', s.bpm ? `${s.bpm} BPM` : '', s.genre || ''].filter(Boolean).join(' · ');
    const rowTitle = isSlot
      ? `Clic para reproducir la ${slotLabel.toLowerCase()} de «${esc(s.title || '')}» en el timeline · clic derecho para asignar audio`
      : (hasSeq || hasOrig || nStems)
        ? `Clic para reproducir «${esc(s.title || '')}» en el timeline${nStems ? ' o practicar por pistas' : ''} · clic derecho para asignar audio`
        : `Clic derecho en «${esc(s.title || '')}» para cargarle secuencia, original o pistas separadas`;
    return `<button class="ssl-row" data-id="${esc(String(s.id))}" title="${rowTitle}">
      ${ssCoverHtml(s)}
      <span class="ssl-row-info">
        <span class="ssl-row-title">${esc(s.title || 'Sin título')}</span>
        <span class="ssl-row-artist">${esc(s.artist || 'Sin artista')}</span>
        ${hits.get(s)?.snippet ? `<span class="ssl-snippet">«${esc(hits.get(s).snippet)}»</span>` : ''}
        <span class="ssl-row-meta">
          ${music ? `<span class="ssl-meta-music">${esc(music)}</span>` : ''}
          ${badges ? `<span class="ssl-tags">${badges}</span>` : ''}
        </span>
      </span>
      <span class="ssl-lyrics ${s.lyrics ? '' : 'is-empty'}" data-act="lyrics" title="${s.lyrics ? 'Ver letra y acordes' : 'Sin letra'}" role="button" aria-label="Ver letra y acordes">
        <svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" stroke-width="2" fill="none"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
      </span>
      <span class="ssl-more" data-act="more" role="button" aria-label="Asignar audio a esta canción" title="Asignar secuencia, original, pistas o carátula">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>
      </span>
      ${check}
    </button>`;
  }).join('');
}

function bindSetlistPanel() {
  const panel = document.getElementById('stems-setlist');
  if (!panel) return;
  const listEl = document.getElementById('stems-setlist-list');
  const searchEl = panel.querySelector('.ssl-search');
  const collapseBtn = document.getElementById('stems-setlist-collapse');

  // Buscador (como el de Pads): píldoras de filtros, ayuda «?» y número de resultados.
  let searchTimer = null;
  setlistSearch = bindSearchBox(panel.querySelector('.ssl-searchbox'), {
    onChange: (v) => { clearTimeout(searchTimer); searchTimer = setTimeout(() => renderSetlistPanel(v), 120); },
    help: [
      { label: 'Palabras sueltas', hint: 'Título, artista, etiquetas o una frase de la letra (sin tildes; tolera una falta)' },
      { label: 'tono:G', hint: 'Por tono (tono:Am, tono:F#…)', tok: 'tono:' },
      { label: 'bpm:120 · bpm:110-130 · bpm:>120', hint: 'Por tempo: exacto (±2), rango, más o menos de', tok: 'bpm:' },
      { label: 'artista:hillsong', hint: 'Solo de ese artista', tok: 'artista:' },
      { label: 'tag:navidad', hint: 'Por etiqueta', tok: 'tag:' },
      { label: 'tiene:secuencia · sin:letra', hint: 'Con o sin secuencia, original, letra o acordes', tok: 'tiene:' },
      { label: 'modo:menor', hint: 'Canciones en tono menor (o modo:mayor)', tok: 'modo:' },
    ],
  });
  renderSetlistPanel();
  // Estado colapsado recordado entre sesiones (igual que la consola).
  // Panel de canciones: recordamos la elección del usuario; si nunca eligió, en
  // ventanas angostas arranca contraído para dejarle el ancho al deck y al timeline.
  try {
    const pref = localStorage.getItem('stems-setlist-collapsed');
    if (pref === '1' || (pref === null && window.innerWidth < 1280)) panel.classList.add('collapsed');
  } catch {}
  const toggleCollapsed = () => {
    const collapsed = panel.classList.toggle('collapsed');
    try { localStorage.setItem('stems-setlist-collapsed', collapsed ? '1' : '0'); } catch {}
  };
  if (collapseBtn) collapseBtn.onclick = toggleCollapsed;
  watchSidePanels(panel, toggleCollapsed);
  // El riel "Canciones" (solo visible colapsado) también expande al hacer clic.
  const rail = panel.querySelector('.ssl-rail');
  if (rail) rail.onclick = toggleCollapsed;

  const addBtn = document.getElementById('stems-setlist-add');
  if (addBtn) addBtn.onclick = addSongFromStems;

  panel.querySelectorAll('.ssl-slot-btn').forEach(b => {
    b.onclick = () => {
      setlistPanelSlot = b.dataset.slot;
      panel.querySelectorAll('.ssl-slot-btn').forEach(x => x.classList.toggle('active', x === b));
      renderSetlistPanel(searchEl ? searchEl.value : '');
    };
  });

  // Clic izquierdo: en modo pendiente (Secuencia/Original) asigna la mezcla al
  // slot activo; en "Todas" no hay slot destino, así que abre el menú de carga.
  const libFilterBtn = document.getElementById('stems-setlist-libfilter');
  if (libFilterBtn) libFilterBtn.onclick = () => {
    setlistOnlyLib = !setlistOnlyLib;
    renderSetlistPanel(searchEl ? searchEl.value : '');
  };

  if (listEl) listEl.onclick = async (e) => {
    const libTag = e.target.closest('[data-act="lib-pack"]');
    if (libTag) {
      e.stopPropagation();
      window.dispatchEvent(new CustomEvent('livepads:open-library', { detail: { packId: libTag.dataset.pack } }));
      return;
    }
    const row = e.target.closest('.ssl-row');
    if (!row) return;
    const song = getSongs().find(s => String(s.id) === row.dataset.id);
    if (!song) return;
    // Botón ⋯: el mismo menú que el clic derecho (que con el dedo no existe).
    if (e.target.closest('.ssl-more')) {
      e.stopPropagation();
      openSongAudioMenu(row, song);
      return;
    }
    // Icono de letra: abre el visor de letra + acordes (no reproduce ni asigna).
    if (e.target.closest('.ssl-lyrics')) {
      e.stopPropagation();
      if (song.lyrics) openLyricsFullscreen(song);
      else toast('Esta canción no tiene letra.', 'info');
      return;
    }
    if (setlistPanelSlot === 'all') {
      // Clic izquierdo en "Todas": carga el audio ya asignado al timeline y lo
      // reproduce. Si tiene secuencia y original, deja elegir; si no tiene
      // ninguno, abre el menú para asignarlo (mismo que el clic derecho).
      const hasSeq = !!song.audio?.sequence;
      const hasOrig = !!song.audio?.original;
      const hasStems = hasSongStems(song);
      const options = (hasSeq ? 1 : 0) + (hasOrig ? 1 : 0) + (hasStems ? 1 : 0);
      if (options > 1) openPlayInTimelineMenu(row, song);
      else if (hasSeq) loadSongAudioIntoTimeline(song, 'sequence');
      else if (hasOrig) loadSongAudioIntoTimeline(song, 'original');
      else if (hasStems) openSongStemsDialog(song, { onLoad: loadSongStemsIntoTimeline });
      else openSongAudioMenu(row, song);
      return;
    }
    loadSongAudioIntoTimeline(song, setlistPanelSlot);
  };

  // Clic derecho (en cualquier modo): menú para cargar secuencia/original.
  if (listEl) listEl.oncontextmenu = (e) => {
    const row = e.target.closest('.ssl-row');
    if (!row) return;
    e.preventDefault();
    const song = getSongs().find(s => String(s.id) === row.dataset.id);
    if (song) openSongAudioMenu(row, song);
  };

  // Si la librería cambia por fuera (otra pantalla, sync), refrescar la lista.
  // `library-reload` = recarga de disco (orphan linker, settings); `songs-changed`
  // = cambio en memoria (crear/asignar desde Pads) — re-render al instante.
  const refreshFromExternal = () => renderSetlistPanel(searchEl ? searchEl.value : '');
  window.addEventListener('livepads:library-reload', refreshFromExternal);
  window.addEventListener('livepads:songs-changed', refreshFromExternal);
}

// Menú contextual del panel: cargar audio a una canción desde Stems. Secuencia
// y Original aceptan archivo; Original además acepta una URL de YouTube (mismo
// flujo que el panel de Pads). Tras cargar, persiste y refresca la lista.
function openSongAudioMenu(anchorEl, song) {
  // Mismas opciones que las tarjetas de Pads (módulo compartido songMenu.js):
  // subir/reemplazar secuencia, original, original desde YouTube, carátula.
  const onAssigned = () => {
    if (window.electronAPI?.saveGiSetlist) window.electronAPI.saveGiSetlist(getSongs());
    window.dispatchEvent(new CustomEvent('livepads:songs-changed'));
    refreshSetlistPanelKeepingSearch();
  };
  const ICO_STEMS = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14"><rect x="3" y="4" width="18" height="4" rx="1"/><rect x="3" y="10" width="18" height="4" rx="1"/><rect x="3" y="16" width="18" height="4" rx="1"/></svg>';
  const n = getSongStems(song).length;
  openCardMoreMenu(anchorEl, [
    ...audioMenuItems(song, onAssigned, { withStems: false }),
    { label: n ? `Pistas separadas (${n}) · practicar` : 'Subir pistas separadas (multitrack)…', icon: ICO_STEMS, onSelect: () => openSongStemsDialog(song, { onLoad: loadSongStemsIntoTimeline }) },
  ]);
}

// ── Pistas por canción: cargar al timeline / guardar desde el timeline ──────

// Carga las pistas elegidas de una canción como tracks independientes (cada
// una con su M/S, volumen y pan) y arranca la reproducción: modo práctica.
// Practicar con las pistas que alguien subió a la canción: abierto a todos los
// planes (es para ensayar; exportar sigue siendo Pro).
export function practiceSongStems(song, stems) { return loadSongStemsIntoTimeline(song, stems); }
export function importReaper() { return importReaperSession(); }

// ── Exportar a REAPER: cada pista en WAV (entera: los recortes y fundidos van en la sesión),
// marcadores, tempo y compás, mezcla (volumen, paneo, silencio). Abre la carpeta al terminar.
async function exportReaperSession() {
  const api = window.electronAPI;
  if (!api?.rppExportBegin) { showToast('Esta versión no puede exportar a REAPER.', 'error'); return; }
  const tracks = engine.getTracks().filter((t) => engine.getTrackBuffer(t.id));
  if (!tracks.length) { showToast('No hay pistas que exportar.', 'info'); return; }
  if (engine.isCurrentlyPlaying()) engine.stop();
  let ses;
  try { ses = await api.rppExportBegin({ name: projectName }); } catch (e) { showToast('No se pudo crear la carpeta: ' + ((e && e.message) || e), 'error'); return; }
  if (!ses) return;
  const overlay = document.getElementById('stems-export-overlay');
  const fill = document.getElementById('stems-export-fill');
  const stageEl = document.getElementById('stems-export-stage');
  document.getElementById('stems-export-title').textContent = 'Exportando a REAPER…';
  overlay.hidden = false; fill.style.width = '0%';
  try {
    const out = [];
    const used = new Set();
    for (let i = 0; i < tracks.length; i++) {
      const t = tracks[i];
      stageEl.textContent = `${i + 1} de ${tracks.length}: ${t.name || 'Pista'}`;
      await new Promise((r) => setTimeout(r, 0));
      let base = String(t.name || 'Pista').trim() || 'Pista';
      for (let n = 2; used.has(base.toLowerCase()); n++) base = `${t.name || 'Pista'} ${n}`;
      used.add(base.toLowerCase());
      const wav = audioBufferToWav(engine.getTrackBuffer(t.id));
      const rel = await api.rppExportFile({ token: ses.token, name: base, bytes: wav });
      const clips = engine.getClips(t.id).map((c) => ({ startSec: c.startSec, endSec: c.endSec, trimStartSec: c.trimStartSec, fadeInSec: c.fadeInSec || 0, fadeOutSec: c.fadeOutSec || 0 }));
      out.push({ name: t.name || base, volume: t.volume, pan: t.pan, muted: t.muted, file: rel, clips });
      fill.style.width = `${Math.round(((i + 1) / (tracks.length + 1)) * 100)}%`;
    }
    const text = writeRpp({ name: projectName, bpm: bpmFloat || bpm, beatsPerBar, beatValue, markers: markers.slice().sort((a, b) => a.atSec - b.atSec).map((m) => ({ label: m.label, atSec: m.atSec })), tracks: out });
    const file = await api.rppExportFinish({ token: ses.token, text, name: projectName });
    fill.style.width = '100%';
    showToast(`Sesión de REAPER lista: ${out.length} pistas, ${markers.length} marcadores (${file.split(/[\\/]/).slice(-2).join('/')}).`, 'success', { ttl: 9000 });
  } catch (e) {
    showToast('No se pudo exportar: ' + ((e && e.message) || e), 'error');
  } finally { overlay.hidden = true; }
}
export function exportReaper() { return exportReaperSession(); }

// Pantallas estrechas (< 1240 px): un solo panel lateral abierto a la vez. Con Canciones y
// Biblioteca abiertos a 1024 px al editor le quedaban ~330 px (el Play se cortaba, el timeline
// y la consola casi no se veían). Abrir uno cierra el otro; al arrancar o al achicar la
// ventana con los dos abiertos, se cierra la Biblioteca.
const SIDE_NARROW = 1240;
function watchSidePanels(setlist, toggleSetlist) {
  const lib = () => document.querySelector('#workspace-stems .stems-library');
  const closeLib = () => { const l = lib(); if (l && !l.classList.contains('collapsed')) l.querySelector('.ssl-collapse-btn[data-act="close"]')?.click(); };
  const bothOpen = () => { const l = lib(); return l && !l.classList.contains('collapsed') && !setlist.classList.contains('collapsed'); };
  const mo = new MutationObserver((muts) => {
    if (window.innerWidth >= SIDE_NARROW) return;
    for (const m of muts) {
      const opened = (m.oldValue || '').split(/\s+/).includes('collapsed') && !m.target.classList.contains('collapsed');
      if (!opened) continue;
      if (m.target === setlist) closeLib();
      else if (!setlist.classList.contains('collapsed')) toggleSetlist();
    }
  });
  const opts = { attributes: true, attributeFilter: ['class'], attributeOldValue: true };
  mo.observe(setlist, opts);
  let tries = 0;
  const attach = () => {
    const l = lib();
    if (l) { mo.observe(l, opts); if (window.innerWidth < SIDE_NARROW && bothOpen()) closeLib(); return; }
    if (++tries < 40) setTimeout(attach, 250);
  };
  attach();
  window.addEventListener('resize', () => { if (window.innerWidth < SIDE_NARROW && bothOpen()) closeLib(); });
}

async function loadSongStemsIntoTimeline(song, stems) {
  if (!stems || !stems.length) return;
  if (importBusy()) return;
  if (engine.getTracks().length > 0) {
    const ok = await confirmDialogAsync({
      title: 'Practicar con pistas',
      message: `Esto vaciará el proyecto actual y cargará ${stems.length} ${stems.length === 1 ? 'pista' : 'pistas'} de «${song.title}». ¿Continuar?`,
      confirmLabel: 'Cargar', danger: true,
    });
    if (!ok) return;
    await resetProject();
  }
  showImportOverlay(stems.length);
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  let done = 0, loaded = 0;
  for (const st of stems) {
    try {
      updateImportOverlay(done, stems.length, st.name || '');
      await new Promise(r => requestAnimationFrame(r));
      const arrayBuffer = await window.electronAPI.readAudioFile(st.url);
      const id = `t${nextTrackId++}`;
      const kind = st.kind && st.kind !== 'stem' ? st.kind : undefined;
      await engine.addTrack({ id, name: st.name || 'Pista', arrayBuffer, kind });
      engine.setTrackColor(id, st.color || STEM_ROLE_COLORS[st.kind] || nextStemColor());
      const fname = `${String(song.title || 'cancion').replace(/[^\w.-]+/g, '_')}-${String(st.name || 'pista').replace(/[^\w.-]+/g, '_')}.mp3`;
      const savedPath = await projectStore.saveStem(id, fname, arrayBuffer);
      appendTrackRow(id, savedPath);
      loaded++;
    } catch (err) {
      console.error('No se pudo cargar la pista', st, err);
      const raw = String(err && err.message || err);
      toast(/ENOENT|no such file|not found|fuera de la carpeta/i.test(raw)
        ? `«${st.name}» todavía no está en esta PC. Sincroniza la biblioteca (Cuenta → Bajar biblioteca) o pide que la suban.`
        : `No se pudo cargar «${st.name}»: ${raw}`);
    }
    done++;
    updateImportOverlay(done, stems.length, '');
  }
  await new Promise(r => setTimeout(r, 250));
  hideImportOverlay({ notify: !inStems() });
  if (!loaded) return;
  projectName = song.title || 'Mi proyecto';
  const nameInput = document.getElementById('stems-project-name');
  if (nameInput) nameInput.value = projectName;
  const tpl = defaultTemplate();
  if (tpl) applyMixTemplate(tpl, { quiet: true });
  refreshTransport();
  requestAnimationFrame(repaintAllFaders);
  scheduleSave();
  engine.seek(0);
  // Si te fuiste a Pads o Aprender mientras cargaba, no arranca a sonar encima de lo que estés haciendo.
  if (!inStems()) return;
  engine.play();
  showToast(`▶ ${loaded} ${loaded === 1 ? 'pista' : 'pistas'} de «${song.title}». Usa M/S en cada una para practicar.`, 'success');
}

// Guarda cada pista de audio del timeline como pista separada de una canción
// (MP3 192 kbps en Stems/<canción>/), y las registra en song.audio.stems.
async function saveTimelineAsSongStems() {
  if (!proOnly('Guardar las pistas en una canción')) return;
  const tracks = engine.getTracks().filter(t => engine.getTrackBuffer(t.id));
  if (!tracks.length) { showToast('No hay pistas de audio en el timeline.', 'info'); return; }
  if (!window.electronAPI?.saveSongStem) { showToast('Esta versión de la app no puede guardar pistas por canción.', 'error'); return; }
  const choice = await pickSongAndSlot({ withSlot: false, title: 'Guardar pistas en…', hint: 'Cada pista del timeline se guarda por separado en la canción elegida.' });
  if (!choice) return;
  const { song } = choice;
  const existing = getSongStems(song);
  if (existing.length) {
    const replace = await confirmDialogAsync({
      title: 'La canción ya tiene pistas',
      message: `«${song.title}» ya tiene ${existing.length} ${existing.length === 1 ? 'pista' : 'pistas'}. ¿Reemplazarlas por las ${tracks.length} del timeline? (Si cancelas, se añaden sin borrar las existentes).`,
      confirmLabel: 'Reemplazar', danger: true,
    });
    if (replace) song.audio.stems = [];
  }
  if (importBusy()) return;
  showImportOverlay(tracks.length, { verb: 'Guardando' });
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  let done = 0, saved = 0;
  for (const t of tracks) {
    try {
      updateImportOverlay(done, tracks.length, `Guardando ${t.name || 'pista'}…`);
      await new Promise(r => requestAnimationFrame(r));
      const mp3 = audioBufferToMp3(engine.getTrackBuffer(t.id));
      const url = await window.electronAPI.saveSongStem({ buffer: mp3, songSlug: songSlug(song), name: t.name || 'pista', ext: 'mp3' });
      attachStem(song, { url, name: t.name || 'Pista', kind: t.kind, color: t.color });
      saved++;
    } catch (err) {
      console.error('No se pudo guardar la pista', t, err);
      toast(`No se pudo guardar «${t.name || 'pista'}»: ${err.message || err}`);
    }
    done++;
    updateImportOverlay(done, tracks.length, '');
  }
  await new Promise(r => setTimeout(r, 250));
  hideImportOverlay();
  if (saved) {
    persistSong(song);
    refreshSetlistPanelKeepingSearch();
    showToast(`✓ ${saved} ${saved === 1 ? 'pista guardada' : 'pistas guardadas'} en «${song.title}». Ya se pueden practicar por separado.`, 'success');
  }
}

// Cuando una canción tiene secuencia Y original, el clic izquierdo abre un menú
// para elegir cuál cargar/reproducir en el timeline.
function openPlayInTimelineMenu(anchorEl, song) {
  const ICO_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15"><polygon points="6,4 20,12 6,20"/></svg>';
  const ICO_STEMS = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="15" height="15"><rect x="3" y="4" width="18" height="4" rx="1"/><rect x="3" y="10" width="18" height="4" rx="1"/><rect x="3" y="16" width="18" height="4" rx="1"/></svg>';
  const n = getSongStems(song).length;
  openCardMoreMenu(anchorEl, [
    ...(song.audio?.sequence ? [{ label: 'Reproducir secuencia', icon: ICO_PLAY, onSelect: () => loadSongAudioIntoTimeline(song, 'sequence') }] : []),
    ...(song.audio?.original ? [{ label: 'Reproducir original',  icon: ICO_PLAY, onSelect: () => loadSongAudioIntoTimeline(song, 'original') }] : []),
    ...(song.audio?.sequence && song.audio?.original ? [{ label: 'Secuencia + original juntas', icon: ICO_PLAY, onSelect: () => loadSongAudioIntoTimeline(song, ['sequence', 'original']) }] : []),
    // Si ya está cargada una de las dos, se puede sumar la otra sin vaciar el proyecto.
    ...['sequence', 'original'].filter(k => song.audio?.[k] && songTypeLoaded(song, k === 'sequence' ? 'original' : 'sequence') && !songTypeLoaded(song, k))
      .map(k => ({ label: `Añadir ${k === 'sequence' ? 'la secuencia' : 'el original'} a este proyecto`, icon: ICO_PLAY, onSelect: () => loadSongAudioIntoTimeline(song, [k], { append: true }) })),
    ...(n ? [{ label: `Pistas separadas (${n}) · practicar`, icon: ICO_STEMS, onSelect: () => openSongStemsDialog(song, { onLoad: loadSongStemsIntoTimeline }) }] : []),
  ]);
}

// Carga el audio ya asignado de una canción (secuencia u original) como una
// pista del timeline de Stems y lo reproduce. Si ya hay un multitrack cargado,
// pide confirmación porque vacía el proyecto actual: mezclar una mezcla
// terminada con stems crudos no tiene sentido. Mismo patrón que importFiles.
const SONG_AUDIO_LABEL = { sequence: 'Secuencia', original: 'Original' };
// ¿Ya está en el proyecto la secuencia/el original de esta canción?
function songTypeLoaded(song, type) {
  const name = `${song.title || 'Canción'} · ${SONG_AUDIO_LABEL[type]}`;
  return engine.getTracks().some(t => t.name === name);
}

// Carga el/los audio(s) de una canción (secuencia, original o las dos) como
// pistas del timeline y los reproduce. Con las dos, cada una va en su pista
// para comparar y pulir la secuencia encima del original (silencia o baja la
// que no quieras oír). `append` = sumar al proyecto actual sin vaciarlo.
async function loadSongAudioIntoTimeline(song, types, { append = false } = {}) {
  if (!proOnly('Cargar los audios de tus canciones en el editor')) return;
  const list = (Array.isArray(types) ? types : [types]).filter(k => song?.audio?.[k]);
  if (!list.length) { showToast('Esa canción no tiene ese audio asignado.', 'info'); return; }
  const what = list.map(k => SONG_AUDIO_LABEL[k]).join(' + ');
  if (importBusy()) return;

  if (!append && engine.getTracks().length > 0) {
    const ok = await confirmDialogAsync({
      title: 'Cargar canción en el timeline',
      message: `Esto vaciará el proyecto actual y cargará «${song.title}» (${what}). ¿Continuar?`,
      confirmLabel: 'Cargar', danger: true,
    });
    if (!ok) return;
    await resetProject();
  }

  showImportOverlay(list.length);
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  try {
    for (const [i, type] of list.entries()) {
      updateImportOverlay(i, list.length, `${song.title || ''} · ${SONG_AUDIO_LABEL[type]}`);
      const arrayBuffer = await window.electronAPI.readAudioFile(song.audio[type]);
      const id = `t${nextTrackId++}`;
      const name = `${song.title || 'Canción'} · ${SONG_AUDIO_LABEL[type]}`;
      await engine.addTrack({ id, name, arrayBuffer });
      engine.setTrackColor(id, nextStemColor());
      const fname = `${String(song.title || 'cancion').replace(/[^\w.-]+/g, '_')}-${type}.mp3`;
      const savedPath = await projectStore.saveStem(id, fname, arrayBuffer);
      appendTrackRow(id, savedPath);
    }
    // El nombre del proyecto pasa a ser la canción, para que se entienda de un
    // vistazo qué se está oyendo (en vez de quedar como "Mi proyecto").
    if (!append) {
      projectName = song.title || 'Mi proyecto';
      const nameInput = document.getElementById('stems-project-name');
      if (nameInput) nameInput.value = projectName;
    }
    updateImportOverlay(list.length, list.length, '');
    await new Promise(r => setTimeout(r, 250));
    hideImportOverlay({ notify: !inStems() });
    refreshTransport();
    scheduleSave();
    if (list.length > 1 || append) showToast('Las dos versiones van en pistas separadas: usa S (solo) y M (silenciar) en cada una para comparar.', 'info');
    if (!append) { engine.seek(0); resumeAutoFollow(); if (inStems()) engine.play(); }
  } catch (err) {
    hideImportOverlay();
    console.error('No se pudo cargar el audio de la canción', err);
    toast(`No se pudo cargar «${song.title || ''}»: ${err.message || err}`);
  }
}

function refreshSetlistPanelKeepingSearch() {
  const se = document.querySelector('#stems-setlist .ssl-search');
  renderSetlistPanel(se ? se.value : '');
}

// Crea una canción nueva desde el panel de Stems usando EL MISMO formulario que
// Pads (songEditFormHTML), dentro de un modal. Al guardar, persiste y refresca.
function addSongFromStems() {
  openNewSongModal({
    onSaved: (newSong) => {
      getSongs().push(newSong);
      if (window.electronAPI?.saveGiSetlist) window.electronAPI.saveGiSetlist(getSongs());
      window.dispatchEvent(new CustomEvent('livepads:songs-changed'));
      refreshSetlistPanelKeepingSearch();
      showToast(`✓ «${newSong.title}» agregada. Clic derecho para cargarle secuencia u original.`, 'success');
    },
  });
}

// (loadSlotFromFile + loadOriginalFromYoutube se movieron al módulo compartido
//  ui/songMenu.js — los usan tanto Stems como las tarjetas de Pads.)

// ── Persistence ───────────────────────────────────────────────────
function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  // Show "Pendiente…" right away so the user knows a save is queued.
  const pill = document.getElementById('stems-save-pill');
  if (pill) {
    pill.hidden = false;
    pill.dataset.state = 'pending';
    pill.textContent = 'Pendiente…';
  }
  saveTimer = setTimeout(doSave, SAVE_DEBOUNCE_MS);
}

async function doSave() {
  saveTimer = null;
  // No guardar DURANTE la reproducción: serializar el estado para el IPC compite
  // con el RAF del playhead y producía un "freeze" al hacer zoom/scroll. Lo
  // diferimos: el pill queda "Pendiente…" y se vuelca al parar (applyPlayingState).
  if (engine.isCurrentlyPlaying()) { saveDeferred = true; return; }
  saveDeferred = false;
  const pill = document.getElementById('stems-save-pill');
  if (pill) { pill.dataset.state = 'saving'; pill.textContent = 'Guardando…'; }
  try {
    await projectStore.saveCurrent(buildSaveState());
    flashSavedPill();
  } catch (e) {
    console.warn('Stem auto-save failed:', e);
  }
}

// Estado completo del proyecto, listo para escribir en project.json.
function buildSaveState() {
    const tracks = engine.getTracks().map(t => {
      const entry = trackRows.get(t.id);
      return {
        id: t.id, kind: t.kind, name: t.name,
        volume: t.volume, pan: t.pan, muted: t.muted, soloed: t.soloed,
        color: t.color || null, offsetSec: t.offsetSec || 0,
        // Recorte (trim) + fades por clip — no destructivo, se reaplica al recargar.
        trimStartSec: t.trimStartSec || 0,
        trimEndSec: (t.trimEndSec != null) ? t.trimEndSec : t.durationSec,
        fadeInSec: t.fadeInSec || 0, fadeOutSec: t.fadeOutSec || 0,
        // Fragmentos (pista dividida): se guardan todos.
        clips: t.clips && t.clips.length > 1 ? t.clips.map(c => ({
          id: c.id, shift: c.shift, trimStartSec: c.trimStartSec, trimEndSec: c.trimEndSec,
          fadeInSec: c.fadeInSec, fadeOutSec: c.fadeOutSec,
        })) : undefined,
        path: entry ? entry.row.dataset.path : null,
        // Pistas MIDI: guardamos las notas editables (el audio va por `path`).
        notes: t.kind === 'midi' ? (trackNotes.get(t.id) || []) : undefined,
        instrument: t.kind === 'midi' ? (trackInstrument.get(t.id) || 'piano') : undefined,
        loopInstrument: trackLoopInstrument.get(t.id) || undefined,
        group: trackGroup.get(t.id) || undefined,
      };
    }).concat(unrestoredCloudTracks.filter((u) => !engine.getTracks().some((t) => t.id === u.id)));
    return {
      projectName,
      linkedSlug: linkedProject ? linkedProject.slug : undefined,   // proyecto con nombre del que es copia de trabajo
      linkedName: linkedProject ? linkedProject.name : undefined,
      bpm, bpmFloat, beatsPerBar, beatValue,
      accentPattern,
      projectKey,             // clave musical (habilita armonías diatónicas)
      masterVolume: engine.getMasterVolume(),
      nextTrackId, nextMarkerId,
      tracks,
      markers,
      foldedGroups: [...foldedGroups],
      // View / preferences — persisted so a reopen restores the exact state.
      pxPerSec: PX_PER_SEC,
      rowHeight: ROW_HEIGHT,
      snapDivision, snapEnabled,
      clickSoundId,
      clickMultiplier,
      clickSubdivision,
      loopEnabled,
      loopStartMarkerId,
      loopEndMarkerId,
      freeLoopA,
      freeLoopB,
      playSpeed
    };
}

// Al cerrar la ventana: si quedaba un guardado en cola (o pospuesto por estar
// reproduciendo), se escribe YA y de forma síncrona. Antes esos cambios se perdían.
window.addEventListener('beforeunload', () => {
  if (!saveTimer && !saveDeferred) return;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  saveDeferred = false;
  try { window.electronAPI?.stemsSaveCurrentSync?.(buildSaveState()); } catch (_) {}
});

function flashSavedPill() {
  const pill = document.getElementById('stems-save-pill');
  if (!pill) return;
  pill.hidden = false;
  pill.dataset.state = 'saved';
  pill.textContent = 'Guardado ✓';
  pill.classList.add('is-on');
  if (pillTimer) clearTimeout(pillTimer);
  pillTimer = setTimeout(() => pill.classList.remove('is-on'), 1500);
}

async function rehydrate(state) {
  clearHistory(); // un proyecto recién cargado arranca sin historial cruzado
  projectName = state.projectName || 'Mi proyecto';
  linkedProject = state.linkedSlug ? { slug: state.linkedSlug, name: state.linkedName || state.projectName || state.linkedSlug } : null;
  document.getElementById('stems-project-name').value = projectName;

  if (typeof state.bpm === 'number') {
    bpm = state.bpm;
    bpmFloat = (typeof state.bpmFloat === 'number') ? state.bpmFloat : state.bpm;
    document.getElementById('stems-bpm').value = bpm;
  }
  if (typeof state.beatsPerBar === 'number') beatsPerBar = state.beatsPerBar;
  if (typeof state.beatValue === 'number') beatValue = state.beatValue;
  // Tonalidad del proyecto — string ("C", "Am", etc.) o null si no se fijó.
  // El display refleja la efectiva (= original transpuesta por el shift
  // master vigente). En este punto currentStemsPitch ya está en 0 porque
  // resetProject() corre antes de rehydrate; igual llamamos al pintor para
  // mantener la invariante "select = effective".
  projectKey = (typeof state.projectKey === 'string' && state.projectKey) ? state.projectKey : null;
  paintEffectiveKeyUI();
  const sigSel = document.getElementById('stems-sig');
  if (sigSel) sigSel.value = `${beatsPerBar}/${beatValue}`;
  // Restore the accent pattern (fall back to a sane default if absent/stale).
  accentPattern = (Array.isArray(state.accentPattern) && state.accentPattern.length === beatsPerBar)
    ? state.accentPattern.map(Boolean)
    : makeDefaultAccent(beatsPerBar);
  renderAccentChips();

  if (typeof state.masterVolume === 'number') {
    engine.setMasterVolume(state.masterVolume);
    document.getElementById('stems-master-vol').value = Math.round(state.masterVolume * 100);
  }

  // Fetch + decode every stem IN PARALLEL (the slow part — disk read + audio
  // decode). Previously this ran one track at a time, so on reopen the tracks
  // trickled in one by one. Now they all decode at once and we add them in
  // the saved order once ready.
  const trackList = (state.tracks || []).filter(t => t.path);
  const ctx = engine.getAudioContext();
  // Mientras se descargan/decodifican los stems guardados, el timeline está
  // vacío y parpadeaba el estado "Sin pistas aún". Mostramos un overlay de
  // "Cargando proyecto…" con progreso para que se entienda que está trabajando.
  if (trackList.length) {
    const empty = document.getElementById('stems-empty');
    if (empty) empty.hidden = true;
    showRestoreOverlay(trackList.length);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  }
  let restoreDone = 0;
  unrestoredCloudTracks = [];
  const decoded = await Promise.all(trackList.map(async (t) => {
    try {
      const audioBuffer = isCloudPath(t.path)
        ? await restoreCloudTrack(t.path)
        : await engine.decodeAudio(await projectStore.fetchStem(t.path));
      return { t, audioBuffer };
    } catch (e) {
      console.warn('Could not load stem', t.id, e);
      if (isCloudPath(t.path)) unrestoredCloudTracks.push(t);
      return null;
    } finally {
      if (trackList.length) updateRestoreOverlay(++restoreDone, trackList.length);
    }
  }));
  for (const d of decoded) {
    if (!d) continue;
    const { t, audioBuffer } = d;
    try {
      await engine.addTrack({ id: t.id, name: t.name, audioBuffer, kind: t.kind || 'stem', offsetSec: t.offsetSec || 0 });
      engine.setTrackVolume(t.id, t.volume);
      engine.setTrackPan(t.id, t.pan);
      if (t.muted)  engine.setTrackMuted(t.id, true);
      if (t.soloed) engine.setTrackSoloed(t.id, true);
      if (t.color)  engine.setTrackColor(t.id, t.color);
      // Recorte + fades por clip. El orden importa: primero trimEnd, luego trimStart
      // (los setters recortan el otro extremo/los fades contra la duración del clip).
      if (typeof t.trimEndSec === 'number')   engine.setTrackTrimEnd(t.id, t.trimEndSec);
      if (typeof t.trimStartSec === 'number') engine.setTrackTrimStart(t.id, t.trimStartSec);
      if (typeof t.fadeInSec === 'number')    engine.setTrackFadeIn(t.id, t.fadeInSec);
      if (typeof t.fadeOutSec === 'number')   engine.setTrackFadeOut(t.id, t.fadeOutSec);
      if (Array.isArray(t.clips) && t.clips.length > 1) engine.setClips(t.id, t.clips);
      // Pistas MIDI: restaura las notas ANTES de pintar la fila (drawMidiRow las usa).
      if (t.kind === 'midi' && Array.isArray(t.notes)) trackNotes.set(t.id, t.notes);
      if (t.kind === 'midi') trackInstrument.set(t.id, t.instrument || 'piano');
      if (t.loopInstrument) trackLoopInstrument.set(t.id, t.loopInstrument);
      if (t.group && t.group.key && t.group.label) trackGroup.set(t.id, { key: String(t.group.key), label: String(t.group.label) });
      appendTrackRow(t.id, t.path);
    } catch (e) {
      console.warn('Could not restore stem', t.id, e);
    }
  }

  if (unrestoredCloudTracks.length) {
    const n = unrestoredCloudTracks.length;
    showToast(`${n} ${n === 1 ? 'pista está' : 'pistas están'} en la nube y no se ${n === 1 ? 'pudo' : 'pudieron'} traer. Revisa tu conexión y vuelve a abrir el proyecto: no se han perdido.`, 'warning');
  }
  if (state.markers) markers = state.markers;
  if (typeof state.nextTrackId === 'number') nextTrackId = state.nextTrackId;
  if (typeof state.nextMarkerId === 'number') nextMarkerId = state.nextMarkerId;
  foldedGroups = new Set(Array.isArray(state.foldedGroups) ? state.foldedGroups : []);
  if (typeof state.pxPerSec === 'number') setZoom(state.pxPerSec);
  if (typeof state.rowHeight === 'number') setRowHeight(state.rowHeight);
  // Snap: nuevo formato (snapDivision) o el viejo booleano (snapToBeat).
  if (typeof state.snapDivision === 'string') snapDivision = state.snapDivision;
  else if (typeof state.snapToBeat === 'boolean') snapDivision = state.snapToBeat ? '1' : 'off';
  // El viejo "Off" del desplegable pasa a ser el imán apagado.
  let snapOn = typeof state.snapEnabled === 'boolean' ? state.snapEnabled : snapDivision !== 'off';
  if (snapDivision === 'off') snapDivision = '1';
  snapEnabled = snapOn;
  paintSnapUI();
  if (typeof state.clickSoundId === 'string') {
    const valid = getClickSounds().some(s => s.id === state.clickSoundId);
    clickSoundId = valid ? state.clickSoundId : 'cowbell';
    const sel = document.getElementById('stems-click-sound');
    if (sel) sel.value = clickSoundId;
  }
  if (state.clickMultiplier === 2 || state.clickMultiplier === 1) {
    clickMultiplier = state.clickMultiplier;
    document.querySelectorAll('.stems-mult-btn').forEach(b =>
      b.classList.toggle('is-on', (parseInt(b.dataset.mult, 10) || 1) === clickMultiplier));
  }
  if (typeof state.clickSubdivision === 'number' && state.clickSubdivision >= 1) {
    clickSubdivision = Math.round(state.clickSubdivision);
    document.querySelectorAll('.stems-metro-opt').forEach(o =>
      o.classList.toggle('is-on', (parseInt(o.dataset.sub, 10) || 1) === clickSubdivision));
    document.getElementById('stems-metro-toggle')?.classList.toggle('is-on', clickSubdivision > 1);
  }
  if (state.loopStartMarkerId) loopStartMarkerId = state.loopStartMarkerId;
  if (state.loopEndMarkerId)   loopEndMarkerId = state.loopEndMarkerId;
  if (typeof state.freeLoopA === 'number') freeLoopA = state.freeLoopA;
  if (typeof state.freeLoopB === 'number') freeLoopB = state.freeLoopB;
  if (typeof state.loopEnabled === 'boolean') {
    loopEnabled = state.loopEnabled;
    const btn = document.getElementById('stems-loop-toggle');
    if (btn) btn.classList.toggle('is-on', loopEnabled);
  }
  // Siempre se aplica (con 1× por defecto): si no se reseteara, abrir un
  // proyecto nuevo heredaría la velocidad lenta del anterior y parecería un bug.
  playSpeed = (typeof state.playSpeed === 'number' && state.playSpeed > 0)
    ? Math.max(0.25, Math.min(2, state.playSpeed)) : 1;
  const speedSelEl = document.getElementById('stems-speed');
  if (speedSelEl) speedSelEl.value = String(playSpeed);
  engine.setPlaybackRate(playSpeed);
  paintSpeed();
  syncLoopRegion(); // pinta el loop (libre o por marcadores) al recargar
  refreshTransport();
  refreshTimelineWidth();
  reflectSoloHighlights();
  hideRestoreOverlay();
  requestAnimationFrame(repaintAllFaders);
}

// ── Save As / Open modals ─────────────────────────────────────────
// Electron 33 disables window.prompt(), so we render small inline modals
// for project naming and project picking instead of relying on native
// prompts. Both share the same dim backdrop + escape-to-close behaviour.

function openSaveAsModal() {
  closeStemsModal();
  const m = document.createElement('div');
  m.id = 'stems-modal';
  m.className = 'stems-modal';
  m.innerHTML = `
    <div class="stems-modal-card">
      <h3>Guardar proyecto como…</h3>
      <p>Se guardará una copia del proyecto actual con este nombre. Podrás abrirlo después desde "Abrir proyecto".</p>
      <input id="stems-modal-name" class="stems-modal-input" placeholder="Nombre del proyecto" autofocus>
      <div class="stems-modal-actions">
        <button class="stems-btn stems-btn--subtle" data-act="cancel">Cancelar</button>
        <button class="stems-btn stems-btn--primary" data-act="save">Guardar</button>
      </div>
    </div>
  `;
  document.body.appendChild(m);
  const input = m.querySelector('#stems-modal-name');
  input.value = projectName;
  requestAnimationFrame(() => { input.focus(); input.select(); });
  m.querySelector('[data-act="cancel"]').onclick = closeStemsModal;
  m.querySelector('[data-act="save"]').onclick = async () => {
    const name = input.value.trim();
    if (!name) return;
    try {
      // Flush any pending save first so the snapshot is up-to-date.
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      await doSave();
      const slug = await window.electronAPI.stemsSaveAs({ name });
      projectName = name;
      linkedProject = { slug: slug || name, name };
      scheduleSave();   // deja el enlace escrito en el proyecto en curso
      document.getElementById('stems-project-name').value = name;
      flashSavedPill();
      closeStemsModal();
    } catch (e) {
      toast('Error: ' + (e.message || e));
    }
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') m.querySelector('[data-act="save"]').click();
    if (e.key === 'Escape') closeStemsModal();
  });
  m.addEventListener('click', (e) => { if (e.target === m) closeStemsModal(); });
}

async function openProjectsModal() {
  closeStemsModal();
  const list = await window.electronAPI.stemsListProjects();
  const m = document.createElement('div');
  m.id = 'stems-modal';
  m.className = 'stems-modal';
  m.innerHTML = `
    <div class="stems-modal-card stems-modal-card--wide">
      <h3>Abrir proyecto</h3>
      <p>Selecciona un proyecto guardado.</p>
      <div class="stems-modal-list" id="stems-modal-list">
        ${list.length === 0
          ? '<div class="stems-modal-empty">No hay proyectos guardados aún. Usa <strong>Guardar como…</strong> primero.</div>'
          : list.map(p => `
            <div class="stems-modal-row" data-slug="${escapeAttr(p.slug)}">
              <div class="stems-modal-row-info">
                <span class="stems-modal-row-name">${escapeHtml(p.name)}</span>
                <span class="stems-modal-row-time">${formatRelTime(p.updatedAt)}</span>
              </div>
              <div class="stems-modal-row-actions">
                <button class="stems-btn stems-btn--subtle" data-act="open">Abrir</button>
                <button class="stems-btn stems-btn--subtle stems-btn--danger" data-act="delete" title="Eliminar este proyecto">×</button>
              </div>
            </div>
          `).join('')}
      </div>
      <div class="stems-modal-actions">
        <button class="stems-btn stems-btn--subtle" data-act="cancel">Cerrar</button>
      </div>
    </div>
  `;
  document.body.appendChild(m);
  m.querySelector('[data-act="cancel"]').onclick = closeStemsModal;
  m.addEventListener('click', (e) => { if (e.target === m) closeStemsModal(); });
  document.addEventListener('keydown', escCloseStemsModal, { once: true });

  m.querySelectorAll('.stems-modal-row').forEach(row => {
    const slug = row.dataset.slug;
    row.querySelector('[data-act="open"]').onclick = async () => {
      try {
        // El proyecto en curso se reemplaza: antes hay que decidir qué pasa con él.
        if (!(await settleCurrentProjectBeforeOpen(list))) return;
        await resetProject();
        const state = await window.electronAPI.stemsLoadProject(slug);
        if (state) {
          await rehydrate(state);
          linkedProject = { slug, name: state.projectName || slug };
          scheduleSave();
        }
        closeStemsModal();
      } catch (e) { toast('No se pudo abrir: ' + (e.message || e)); }
    };
    row.querySelector('[data-act="delete"]').onclick = async () => {
      const projName = row.querySelector('.stems-modal-row-name').textContent;
      const ok = await confirmDialogAsync({
        title: 'Eliminar proyecto',
        message: `¿Eliminar el proyecto "${projName}"? Esto borra sus stems del disco.`,
        confirmLabel: 'Eliminar', danger: true,
      });
      if (!ok) return;
      try {
        await window.electronAPI.stemsDeleteProject(slug);
        row.remove();
      } catch (e) { toast('No se pudo eliminar: ' + (e.message || e)); }
    };
  });
}
// Antes de abrir otro proyecto: si el actual tiene contenido, se pregunta si
// guardarlo (en su proyecto con nombre, o como uno nuevo). Devuelve false si el
// usuario cancela. Abrir sin preguntar borraba todo lo editado desde el último
// «Guardar como…».
async function settleCurrentProjectBeforeOpen(existing = []) {
  if (engine.getTracks().length === 0 && markers.length === 0) return true;
  let name = linkedProject ? linkedProject.name : (projectName || 'Mi proyecto');
  if (!linkedProject) {
    // Sin enlace: no pisar un proyecto guardado que casualmente se llame igual.
    const taken = new Set(existing.map((p) => String(p.name || '').toLowerCase()));
    const base = name; let n = 2;
    while (taken.has(name.toLowerCase())) name = `${base} (${n++})`;
  }
  const choice = await new Promise((resolve) => {
    const ov = document.createElement('div');
    ov.className = 'stems-modal';
    ov.style.zIndex = '10001';
    ov.innerHTML = `
      <div class="stems-modal-card" role="dialog" aria-modal="true">
        <h3>¿Guardar el proyecto actual?</h3>
        <p>Al abrir otro proyecto, el que tienes en pantalla se cierra. ${linkedProject
          ? `Puedes guardar sus cambios en <strong>${escapeHtml(name)}</strong>.`
          : `Todavía no está guardado con nombre; puedes guardarlo como <strong>${escapeHtml(name)}</strong>.`}</p>
        <div class="stems-modal-actions">
          <button class="stems-btn stems-btn--subtle" data-c="cancel">Cancelar</button>
          <button class="stems-btn stems-btn--subtle stems-btn--danger" data-c="discard">Abrir sin guardar</button>
          <button class="stems-btn stems-btn--primary" data-c="save">Guardar y abrir</button>
        </div>
      </div>`;
    const done = (v) => { document.removeEventListener('keydown', onKey, true); ov.remove(); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done('cancel'); } };
    ov.addEventListener('click', (e) => {
      const c = e.target.closest('[data-c]');
      if (c) done(c.dataset.c); else if (e.target === ov) done('cancel');
    });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(ov);
    ov.querySelector('[data-c="save"]').focus();
  });
  if (choice === 'cancel') return false;
  if (choice === 'save') {
    if (engine.isCurrentlyPlaying()) engine.stop();     // con audio sonando el guardado se pospone
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    await projectStore.saveCurrent(buildSaveState());
    await window.electronAPI.stemsSaveAs({ name });
  }
  return true;
}
function escCloseStemsModal(e) {
  if (e.key === 'Escape') closeStemsModal();
}
function closeStemsModal() {
  document.getElementById('stems-modal')?.remove();
}
function formatRelTime(ms) {
  if (!ms) return '';
  const d = Date.now() - ms;
  const min = Math.floor(d / 60000);
  if (min < 1) return 'hace unos segundos';
  if (min < 60) return `hace ${min} min`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `hace ${hr} h`;
  const day = Math.floor(hr / 24);
  return `hace ${day} día${day === 1 ? '' : 's'}`;
}

async function resetProject() {
  unrestoredCloudTracks = [];
  if (engine.isCurrentlyPlaying()) engine.stop();
  for (const id of Array.from(trackRows.keys())) {
    const entry = trackRows.get(id);
    engine.removeTrack(id);
    if (entry) {
      await projectStore.removeStem(entry.row.dataset.path);
      entry.row.remove();
      if (entry.console) entry.console.remove();
    }
  }
  trackRows.clear();
  peaksCache.clear();
  originalBuffers.clear();
  trackNotes.clear();
  trackInstrument.clear();
  trackLoopInstrument.clear();
  // Limpiar el historial: si no, un Ctrl+Z tras "Nuevo" intentaría restaurar
  // pistas del proyecto anterior (ids viejos / stems ya borrados) → roto.
  clearHistory();
  freeLoopA = null; freeLoopB = null;
  loopStartMarkerId = null; loopEndMarkerId = null; loopEnabled = false;
  syncLoopRegion();
  clearRange();
  selectedMarkerId = null;
  currentStemsPitch = 0;
  paintStemsPitchUI();
  projectKey = null;
  paintEffectiveKeyUI();
  markers = [];
  nextTrackId = 1;
  nextMarkerId = 1;
  projectName = 'Mi proyecto';
  linkedProject = null;
  bpm = 120; bpmFloat = 120; beatsPerBar = 4; beatValue = 4;
  document.getElementById('stems-project-name').value = projectName;
  document.getElementById('stems-bpm').value = bpm;
  document.getElementById('stems-sig').value = '4/4';
  document.getElementById('stems-empty').hidden = false;
  document.getElementById('workspace-stems')?.classList.remove('has-tracks');
  refreshTransport();
  refreshTimelineWidth();
  redrawMarkers();
  await projectStore.clearCurrent();
}

function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function escapeAttr(str) {
  return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}
