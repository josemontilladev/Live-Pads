// Piano virtual de la pantalla de PADS. Es solo para TOCAR/escuchar notas o
// sacar una melodía rápida — sin grabación ni pistas (a diferencia del de
// Stems). Reusa el sonido del sampler (pianoSampler) y responde al controlador
// MIDI cuando está visible. Mismo look (clases .pk-* / .stems-piano).

import { createWheels } from './pkWheels.js';
import * as piano from '../stems/pianoSampler.js';
import { setPadsNoteHandler, getDrumRoute, setDrumRoute, hitGmDrum, currentKit } from '../midi/midiBindings.js';
import { routeById, splitToGm, drumKeyLabel } from '../midi/drumSplitCore.js';
import { toggleFxPopover, toggleDrumsPopover, closePianoPopover, togglePianoPopover, placePianoPopover } from './pianoFxPanel.js';
import { allSounds, soundOptionsHtml, sameSound, loadCustomSounds, saveCustomSounds, normalizeSound, loadTranspose, saveTranspose } from '../stems/pianoRig.js';
import { normalizeFx } from '../stems/pianoFx.js';
import { mountRig, renderLayers, syncKnobs, startMeters, stopMeters } from './pianoRigPanel.js';

const FX_ICON = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14" aria-hidden="true"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>';
const MIX_ICON = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14" aria-hidden="true"><circle cx="7" cy="12" r="3.2"/><circle cx="17" cy="12" r="3.2"/><path d="M7 3v5.8M7 15.2V21M17 3v5.8M17 15.2V21"/></svg>';
const SAVE_ICON = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="13" height="13" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/></svg>';
const DOCK_ICON = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18"/></svg>';
const FLOAT_ICON = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><rect x="9" y="10" width="9" height="6" rx="1"/></svg>';
const DRUM_ICON = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="14" height="14" aria-hidden="true"><ellipse cx="12" cy="9" rx="8" ry="3"/><path d="M4 9v6c0 1.7 3.6 3 8 3s8-1.3 8-3V9M8 3l3 5M16 3l-3 5"/></svg>';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const WHITE_PC = new Set([0, 2, 4, 5, 7, 9, 11]);
const OCTAVES_VISIBLE = 3;
const MIN_OCTAVE = 0, MAX_OCTAVE = 6;
const KEY_SEMITONE = {
  z: 0, s: 1, x: 2, d: 3, c: 4, v: 5, g: 6, b: 7, h: 8, n: 9, j: 10, m: 11,
  q: 12, '2': 13, w: 14, '3': 15, e: 16, r: 17, '5': 18, t: 19, '6': 20, y: 21, '7': 22, u: 23, i: 24,
};
const PC_KEY_BY_OFFSET = {};
for (const [k, off] of Object.entries(KEY_SEMITONE)) PC_KEY_BY_OFFSET[off] = k.toUpperCase();
const heldKeys = new Map();

let wheels = null;
let panelEl = null, kbEl = null, octLabel = null;
let isOpen = false, mounted = false;
let baseOctave = 3;
let mouseHeldMidi = null;
let onOpenChange = null;
let customSounds = loadCustomSounds();
let transpose = loadTranspose();
const sounding = new Map();     // tecla pulsada → nota que suena (con el transporte)
let rigOpen = true;
try {
  const v = localStorage.getItem('livepads.piano.rigOpen');
  // Sin preferencia: en pantallas bajas arranca solo con el teclado (caben los pads).
  rigOpen = v == null ? window.innerHeight >= 860 : v !== '0';
} catch (_) {}
// Acoplado (por defecto): el piano ocupa una franja bajo los drum pads y los
// pads de notas, que se encogen para que todo quepa en una sola pantalla.
let docked = true;
try { docked = localStorage.getItem('livepads.piano.docked') !== '0'; } catch (_) {}
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function noteName(midi) { return NOTE_NAMES[midi % 12] + (Math.floor(midi / 12) - 1); }
function noteLabel(midi) { return NOTE_NAMES[midi % 12]; }
function midiForKey(k) { return (baseOctave + 1) * 12 + KEY_SEMITONE[k]; }

// Crea el panel (una vez) y lo deja oculto. onChange(open) refleja el botón.
function ensureMounted(onChange) {
  onOpenChange = onChange || onOpenChange;
  if (mounted) return;
  mounted = true;
  panelEl = document.createElement('section');
  panelEl.className = 'stems-piano';
  panelEl.id = 'pads-piano';
  panelEl.hidden = true;
  panelEl.innerHTML = `
    <div class="pk-bar">
      <span class="pk-title">
        <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="15" height="15"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v9M15 4v9M7.5 4v6M12 4v6M16.5 4v6"/></svg>
        Piano
      </span>
      <div class="pk-sound" role="group" aria-label="Sonido">
        <button class="pk-oct-btn" id="pk-sound-prev" type="button" title="Sonido anterior" aria-label="Sonido anterior">‹</button>
        <select class="pk-inst pk-sound-sel" id="pk-sound-pads" title="Sonido del piano (también con Program Change desde el teclado)" aria-label="Sonido del piano"></select>
        <button class="pk-oct-btn" id="pk-sound-next" type="button" title="Sonido siguiente" aria-label="Sonido siguiente">›</button>
        <span class="pk-mod" id="pk-sound-mod" title="Sonido modificado: pulsa Guardar para conservarlo" role="img" aria-label="Sonido modificado" hidden></span>
        <button class="pk-reverb pk-save" id="pk-save-pads" type="button" title="Guardar este sonido en «Mis sonidos»" aria-haspopup="dialog" aria-expanded="false">${SAVE_ICON}<span>Guardar</span></button>
      </div>
      <div class="pk-octave" role="group" aria-label="Transportar">
        <span class="pk-mini-label">Tono</span>
        <button class="pk-oct-btn" id="pk-tr-down-pads" type="button" title="Bajar medio tono" aria-label="Bajar medio tono">−</button>
        <span class="pk-oct-label pk-tr-label" id="pk-tr-label-pads" title="Transporte en semitonos">0</span>
        <button class="pk-oct-btn" id="pk-tr-up-pads" type="button" title="Subir medio tono" aria-label="Subir medio tono">+</button>
      </div>
      <div class="pk-octave" role="group" aria-label="Octava">
        <button class="pk-oct-btn" id="pk-oct-down-pads" type="button" title="Bajar octava" aria-label="Bajar octava">−</button>
        <span class="pk-oct-label" id="pk-oct-label-pads">C3–C6</span>
        <button class="pk-oct-btn" id="pk-oct-up-pads" type="button" title="Subir octava" aria-label="Subir octava">+</button>
      </div>
      <label class="pk-vol">
        <span>Vol</span>
        <input type="range" id="pk-vol-pads" min="0" max="100" value="90" class="stems-range stems-range--fill" aria-label="Volumen del piano">
      </label>
      <button class="pk-reverb" id="pk-fx-pads" type="button" title="Reverb, delay, brillo y tacto del teclado" aria-haspopup="dialog" aria-expanded="false">${FX_ICON}<span>Efectos</span></button>
      <button class="pk-reverb" id="pk-drums-pads" type="button" title="Tocar la batería a la vez con el teclado MIDI" aria-haspopup="dialog" aria-expanded="false">${DRUM_ICON}<span>Batería</span><span class="pk-btn-sub" id="pk-drums-state"></span></button>
      <button class="pk-reverb pk-icon-btn${rigOpen ? ' is-on' : ''}" id="pk-mix-pads" type="button" title="Mostrar u ocultar capas y perillas" aria-label="Capas y perillas" aria-pressed="${rigOpen}">${MIX_ICON}</button>
      <button class="pk-reverb pk-icon-btn" id="pk-dock-pads" type="button"></button>
      <button class="pk-close ui-close" id="pk-close-pads" type="button" title="Cerrar piano" aria-label="Cerrar piano">✕</button>
    </div>
    <div class="pk-rig-wrap" id="pk-rig-pads"${rigOpen ? '' : ' hidden'}></div>
    <div class="pk-keyrow"><div class="pk-keys" id="pk-keys-pads"></div></div>`;
  document.body.appendChild(panelEl);
  kbEl = panelEl.querySelector('#pk-keys-pads');
  // Ruedas de bend y modulación junto al teclado (para teclados sin ruedas).
  wheels = createWheels({ onBend: (v) => piano.setPitchBend(v), onMod: (v) => piano.setModulation(v) });
  panelEl.querySelector('.pk-keyrow').prepend(wheels.el);
  octLabel = panelEl.querySelector('#pk-oct-label-pads');

  panelEl.querySelector('#pk-oct-down-pads').onclick = () => shiftOctave(-1);
  panelEl.querySelector('#pk-oct-up-pads').onclick = () => shiftOctave(1);
  panelEl.querySelector('#pk-close-pads').onclick = () => closePadsPiano();
  panelEl.querySelector('#pk-vol-pads').oninput = (e) => piano.setVolume(parseInt(e.target.value, 10) / 100);
  const soundSel = panelEl.querySelector('#pk-sound-pads');
  soundSel.onchange = () => { selectSound(soundSel.value); soundSel.blur(); };
  panelEl.querySelector('#pk-sound-prev').onclick = () => stepSound(-1);
  panelEl.querySelector('#pk-sound-next').onclick = () => stepSound(1);
  const saveBtn = panelEl.querySelector('#pk-save-pads');
  saveBtn.onclick = () => toggleSavePopover(saveBtn);
  panelEl.querySelector('#pk-tr-down-pads').onclick = () => shiftTranspose(-1);
  panelEl.querySelector('#pk-tr-up-pads').onclick = () => shiftTranspose(1);
  paintTranspose();
  const mixBtn = panelEl.querySelector('#pk-mix-pads');
  mixBtn.onclick = () => toggleRig();
  panelEl.querySelector('#pk-dock-pads').onclick = () => setDocked(!docked);
  paintDock();
  mountRig(panelEl.querySelector('#pk-rig-pads'), { onChange: paintSound });
  window.addEventListener('lp-piano-fx', paintSound);
  renderSoundSelect();
  const fxBtn = panelEl.querySelector('#pk-fx-pads');
  fxBtn.onclick = () => toggleFxPopover(fxBtn);
  const drumsBtn = panelEl.querySelector('#pk-drums-pads');
  drumsBtn.onclick = () => toggleDrumsPopover(drumsBtn, {
    get: getDrumRoute,
    set: (id) => { setDrumRoute(id); paintDrumsState(); renderKeyboard(); },
  });
  paintDrumsState();
  // El delay sigue el tempo del metrónomo de Pads.
  document.getElementById('bpm-slider')?.addEventListener('input', () => piano.refreshTempo());

  wireMouse();
  wireComputerKeyboard();
  makeDraggable(panelEl, panelEl.querySelector('.pk-bar'));
  renderKeyboard();
}

function paintDrumsState() {
  const r = routeById(getDrumRoute());
  const st = panelEl?.querySelector('#pk-drums-state');
  const btn = panelEl?.querySelector('#pk-drums-pads');
  if (st) st.textContent = r.id === 'off' ? 'no' : r.split ? 'izq.' : 'pads';
  btn?.classList.toggle('is-on', r.id !== 'off');
  if (btn) btn.title = `Batería con el piano: ${r.name}. Clic para cambiar.`;
}

// ── Sonidos ───────────────────────────────────────────────────────
function sounds() { return allSounds(customSounds); }
function findSound(id) { return sounds().find(x => x.id === id) || null; }

function renderSoundSelect() {
  const sel = panelEl?.querySelector('#pk-sound-pads');
  if (!sel) return;
  const { soundId } = piano.getRig();
  const known = !!findSound(soundId);
  // <selectedcontent>: el botón copia la opción elegida (solo se ve el nombre; la
  // descripción de cada sonido aparece en la lista abierta).
  sel.innerHTML = '<button type="button" class="pk-sound-btn"><selectedcontent></selectedcontent></button>'
    + (known ? '' : '<option value="">Personalizado</option>') + soundOptionsHtml(customSounds, esc);
  sel.value = known ? soundId : '';
  paintSound();
}
// «modificado» cuando las capas o los efectos ya no son los del sonido elegido.
function paintSound() {
  const mod = panelEl?.querySelector('#pk-sound-mod');
  if (!mod) return;
  const rig = piano.getRig();
  const s = findSound(rig.soundId);
  mod.hidden = !s || sameSound(rig.layers, piano.getFx(), s, normalizeFx);
  panelEl.querySelector('#pk-save-pads')?.classList.toggle('is-on', !mod.hidden);
}
function selectSound(id) {
  const s = findSound(id);
  if (!s) return;
  piano.applySound(s);
  renderSoundSelect(); renderLayers(); syncKnobs();
  if (isOpen && !piano.isRigLoaded()) piano.loadRigSamples().catch(() => {});
}
function stepSound(dir) {
  const list = sounds();
  const i = list.findIndex(x => x.id === piano.getRig().soundId);
  const n = list[(i < 0 ? 0 : i + dir + list.length) % list.length];
  if (n) selectSound(n.id);
}

function toggleSavePopover(anchor) {
  togglePianoPopover(anchor, 'pk-pop-save', 'Guardar sonido', function render(el) {
    const cur = findSound(piano.getRig().soundId);
    const own = cur && cur.custom ? cur : null;
    const suggest = own ? own.name : cur ? `${cur.name} (mío)` : 'Mi sonido';
    el.innerHTML = `
      <div class="pk-pop-head"><span>Guardar sonido</span><button type="button" class="pk-pop-x ui-close" data-act="close" aria-label="Cerrar">✕</button></div>
      <p class="pk-pop-intro">Guarda las capas, sus volúmenes y los efectos. Aparece en «Mis sonidos».</p>
      ${own ? `<button type="button" class="pk-pop-btn pk-pop-btn--main" data-act="overwrite">Sobrescribir «${esc(own.name)}»</button>` : ''}
      <label class="pk-pop-label" for="pk-save-name">${own ? 'O guárdalo como uno nuevo' : 'Nombre'}</label>
      <div class="pk-save-row">
        <input type="text" id="pk-save-name" class="pk-save-input" maxlength="40" value="${esc(suggest)}" autocomplete="off" spellcheck="false">
        <button type="button" class="pk-pop-btn${own ? '' : ' pk-pop-btn--main'}" data-act="new">Guardar</button>
      </div>
      ${own ? `<button type="button" class="pk-pop-btn pk-pop-btn--danger" data-act="delete">Eliminar «${esc(own.name)}»</button>` : ''}`;
    const close = () => closePianoPopover();
    el.querySelector('[data-act="close"]').onclick = close;
    const snapshot = (base) => normalizeSound({ ...base, layers: piano.getRig().layers, fx: piano.getFx() });
    const nameIn = el.querySelector('#pk-save-name');
    const saveNew = () => {
      const name = nameIn.value.trim();
      if (!name) { nameIn.focus(); return; }
      const s = snapshot({ id: `u-${Date.now().toString(36)}`, name });
      customSounds.push(s); saveCustomSounds(customSounds);
      piano.setRig({ soundId: s.id });
      renderSoundSelect(); close();
    };
    el.querySelector('[data-act="new"]').onclick = saveNew;
    nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveNew(); } e.stopPropagation(); });
    el.querySelector('[data-act="overwrite"]')?.addEventListener('click', () => {
      const i = customSounds.findIndex(x => x.id === own.id);
      if (i >= 0) customSounds[i] = snapshot(own);
      saveCustomSounds(customSounds); renderSoundSelect(); close();
    });
    el.querySelector('[data-act="delete"]')?.addEventListener('click', () => {
      customSounds = customSounds.filter(x => x.id !== own.id);
      saveCustomSounds(customSounds);
      piano.setRig({ soundId: null });
      renderSoundSelect(); close();
    });
    setTimeout(() => { nameIn.focus(); nameIn.select(); placePianoPopover(); }, 0);
  });
}

// ── Transporte (semitonos) ────────────────────────────────────────
function paintTranspose() {
  const lab = panelEl?.querySelector('#pk-tr-label-pads');
  if (!lab) return;
  lab.textContent = transpose > 0 ? `+${transpose}` : transpose < 0 ? `−${-transpose}` : '0';
  lab.classList.toggle('is-on', transpose !== 0);
}
function shiftTranspose(d) {
  const n = Math.max(-12, Math.min(12, transpose + d));
  if (n === transpose) return;
  transpose = n; saveTranspose(n); paintTranspose();
}

// ── Acoplado / flotante ───────────────────────────────────────────
function paintDock() {
  const b = panelEl?.querySelector('#pk-dock-pads');
  if (!b) return;
  b.innerHTML = docked ? FLOAT_ICON : DOCK_ICON;
  b.title = docked ? 'Ventana flotante (se puede mover encima de los pads)' : 'Acoplar abajo: piano, pads de notas y drum pads en una sola pantalla';
  b.setAttribute('aria-label', docked ? 'Piano en ventana flotante' : 'Acoplar el piano abajo');
}
function placePanel() {
  const stage = document.getElementById('stage');
  const dock = docked && isOpen && stage;
  if (dock && panelEl.parentElement !== stage) stage.appendChild(panelEl);
  if (!dock && panelEl.parentElement !== document.body) document.body.appendChild(panelEl);
  panelEl.classList.toggle('is-docked', !!dock);
  // Pantallas bajas: capas y perillas encima de los pads en vez de empujarlos.
  panelEl.classList.toggle('rig-float', !!dock && window.innerHeight < 900);
  document.body.classList.toggle('pads-piano-docked', !!dock);
  if (dock) for (const k of ['left', 'top', 'right', 'bottom', 'transform', 'width', 'height']) panelEl.style[k] = '';
}
window.addEventListener('resize', () => { if (isOpen && panelEl) placePanel(); });
function setDocked(on) {
  docked = !!on;
  try { localStorage.setItem('livepads.piano.docked', docked ? '1' : '0'); } catch (_) {}
  closePianoPopover();
  placePanel(); paintDock();
}

function toggleRig() {
  rigOpen = !rigOpen;
  try { localStorage.setItem('livepads.piano.rigOpen', rigOpen ? '1' : '0'); } catch (_) {}
  panelEl.querySelector('#pk-rig-pads').hidden = !rigOpen;
  const b = panelEl.querySelector('#pk-mix-pads');
  b.classList.toggle('is-on', rigOpen); b.setAttribute('aria-pressed', String(rigOpen));
  // Si el panel se había redimensionado a mano, que no corte la mesa.
  panelEl.style.height = '';
  if (rigOpen) startMeters(); else stopMeters();
}

// Toca/suelta en el piano (con el transporte); recuerda la nota que sonó.
function pianoOn(key, vel) {
  const m = Math.max(0, Math.min(127, key + transpose));
  const prev = sounding.get(key);
  if (prev != null && prev !== m) piano.noteOff(prev);
  sounding.set(key, m);
  piano.noteOn(m, vel, piano.RIG);
}
function pianoOff(key) {
  const m = sounding.has(key) ? sounding.get(key) : key + transpose;
  sounding.delete(key);
  piano.noteOff(m);
}

function padsBpm() {
  const v = Number(window.__lpTempo?.get?.() ?? document.getElementById('bpm-slider')?.value);
  return Number.isFinite(v) && v > 0 ? v : 120;
}

// Zona de batería del teclado (modo «mano izquierda»): nota → nota GM o null.
function drumZoneGm(midi) {
  const r = routeById(getDrumRoute());
  if (!r.split || midi >= r.split) return null;
  return splitToGm(midi, r.split);
}

function wireComputerKeyboard() {
  document.addEventListener('keydown', (e) => {
    if (!isOpen || e.ctrlKey || e.metaKey || e.altKey) return;
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (k === '-') { e.preventDefault(); e.stopImmediatePropagation(); shiftOctave(-1); return; }
    if (k === '=' || k === '+') { e.preventDefault(); e.stopImmediatePropagation(); shiftOctave(1); return; }
    if (!(k in KEY_SEMITONE)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat || heldKeys.has(k)) return;
    const midi = midiForKey(k);
    heldKeys.set(k, midi);
    play(midi, 100);
  }, true);
  document.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (!heldKeys.has(k)) return;
    const midi = heldKeys.get(k);
    heldKeys.delete(k);
    release(midi);
  }, true);
}

function makeDraggable(panel, handle) {
  if (!handle) return;
  let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
  handle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input, select, label, .stems-range')) return;
    if (panel.classList.contains('is-docked')) return;   // acoplado: no se arrastra
    dragging = true;
    const r = panel.getBoundingClientRect();
    panel.style.left = `${r.left}px`; panel.style.top = `${r.top}px`;
    panel.style.right = 'auto'; panel.style.bottom = 'auto'; panel.style.transform = 'none';
    sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
    try { handle.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    let nx = Math.max(8, Math.min(window.innerWidth - panel.offsetWidth - 8, ox + (e.clientX - sx)));
    let ny = Math.max(52, Math.min(window.innerHeight - 60, oy + (e.clientY - sy)));
    panel.style.left = `${nx}px`; panel.style.top = `${ny}px`;
  });
  const end = (e) => { dragging = false; try { handle.releasePointerCapture(e.pointerId); } catch (_) {} };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

function renderKeyboard() {
  const low = (baseOctave + 1) * 12;
  const high = low + OCTAVES_VISIBLE * 12;
  const whites = [], blacks = [];
  for (let m = low; m <= high; m++) (WHITE_PC.has(m % 12) ? whites : blacks).push(m);
  const whiteIndex = new Map(whites.map((m, i) => [m, i]));
  const n = whites.length;
  const pcKey = (m) => PC_KEY_BY_OFFSET[m - low] || '';
  const kit = currentKit();
  const zone = (m) => { const gm = drumZoneGm(m); return gm == null ? null : (drumKeyLabel(kit, gm) || '·'); };
  const whiteHtml = whites.map(m => {
    const pk = pcKey(m);
    const dz = zone(m);
    return `<div class="pk-key pk-white${dz ? ' is-drum' : ''}" data-midi="${m}"${dz ? ` title="Batería: ${dz}"` : ''}>` +
      (pk ? `<span class="pk-pckey">${pk}</span>` : '') +
      (dz ? `<span class="pk-drum">${dz}</span>` : '') +
      `<span class="pk-name">${noteLabel(m)}</span></div>`;
  }).join('');
  const blackHtml = blacks.map(m => {
    const leftPct = ((whiteIndex.get(m - 1) + 1) / n) * 100;
    const pk = pcKey(m);
    const dz = zone(m);
    return `<div class="pk-key pk-black${dz ? ' is-drum' : ''}" data-midi="${m}" style="left:${leftPct.toFixed(4)}%"${dz ? ` title="Batería: ${dz}"` : ''}>` +
      (pk ? `<span class="pk-pckey">${pk}</span>` : '') + `</div>`;
  }).join('');
  kbEl.style.setProperty('--pk-nwhite', n);
  kbEl.innerHTML = `<div class="pk-whites">${whiteHtml}</div><div class="pk-blacks">${blackHtml}</div>`;
  octLabel.textContent = `${noteName(low)}–${noteName(high)}`;
}

function shiftOctave(dir) {
  const next = Math.max(MIN_OCTAVE, Math.min(MAX_OCTAVE, baseOctave + dir));
  if (next === baseOctave) return;
  baseOctave = next;
  renderKeyboard();
}

function keyEl(midi) { return kbEl?.querySelector(`.pk-key[data-midi="${midi}"]`); }
function highlight(midi, on) { keyEl(midi)?.classList.toggle('is-active', on); }

// Ratón y teclado de la PC: en la zona de batería suenan los drum pads.
function play(midi, velocity) {
  const gm = drumZoneGm(midi);
  if (gm != null) { hitGmDrum(gm, velocity); flash(midi); return; }
  pianoOn(midi, velocity); highlight(midi, true);
}
function release(midi) {
  if (drumZoneGm(midi) != null) return;
  pianoOff(midi); highlight(midi, false);
}
function flash(midi) { highlight(midi, true); setTimeout(() => highlight(midi, false), 110); }

// Notas del controlador que midiBindings ya mandó al piano (la batería la toca él).
function handleMidiNote(type, midi, velocity) {
  if (type === 'sustain') { piano.setSustain(velocity >= 64); return; }
  if (type === 'bend') { piano.setPitchBend(velocity); wheels?.setBend(velocity); return; }
  if (type === 'mod') { piano.setModulation(velocity / 127); wheels?.setMod(velocity / 127); return; }
  if (type === 'program') { const s = sounds()[midi]; if (s) selectSound(s.id); return; }
  if (type === 'on') { pianoOn(midi, piano.shapeVelocity(velocity)); highlight(midi, true); }
  else { pianoOff(midi); highlight(midi, false); }
}

function wireMouse() {
  kbEl.addEventListener('pointerdown', (e) => {
    const k = e.target.closest('.pk-key');
    if (!k) return;
    e.preventDefault();
    const midi = parseInt(k.dataset.midi, 10);
    mouseHeldMidi = midi;
    play(midi, 100);
  });
  document.addEventListener('pointerup', () => {
    if (mouseHeldMidi != null) { release(mouseHeldMidi); mouseHeldMidi = null; }
  });
}

// ── API pública ───────────────────────────────────────────────────
export function mountPadsPiano(onChange) { ensureMounted(onChange); }
export function isPadsPianoOpen() { return isOpen; }
export function togglePadsPiano(onChange) { return isOpen ? closePadsPiano() : openPadsPiano(onChange); }

export async function openPadsPiano(onChange) {
  ensureMounted(onChange);
  if (isOpen) return;
  isOpen = true;
  panelEl.hidden = false;
  placePanel();
  piano.setTempoProvider(padsBpm);
  renderKeyboard();   // el kit o el modo de batería pueden haber cambiado
  setPadsNoteHandler(handleMidiNote); // las notas del controlador van al piano
  onOpenChange?.(true);
  renderSoundSelect();
  if (rigOpen) startMeters();
  if (!piano.isRigLoaded()) {
    try { await piano.loadRigSamples(); } catch (e) { console.warn('piano load failed', e); }
  }
}

export function closePadsPiano() {
  if (!isOpen) return;
  isOpen = false;
  setPadsNoteHandler(null);
  closePianoPopover();
  stopMeters();
  piano.panic();
  sounding.clear();
  heldKeys.clear();
  if (mouseHeldMidi != null) { highlight(mouseHeldMidi, false); mouseHeldMidi = null; }
  if (panelEl) { panelEl.hidden = true; panelEl.classList.remove('is-docked'); }
  document.body.classList.remove('pads-piano-docked');
  onOpenChange?.(false);
}

// Corte de pánico (Esc global): suelta todo.
export function padsPianoPanic() {
  piano.panic();
  sounding.clear();
  heldKeys.clear();
  kbEl?.querySelectorAll('.pk-key.is-active').forEach(k => k.classList.remove('is-active'));
}
