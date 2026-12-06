// ─────────────────────────────────────────────────────────────────────────
// «Acordes» (Herramientas): toca los acordes del tono de la canción con un botón
// (idea de Chord Lab, para la adoración):
//   · 7 botones con los acordes del tono (I ii iii IV V vi vii°); teclas 1–7.
//   · Variaciones en un «joystick» de 8 direcciones (sus4, add9, 7, 7M, sus2, 6,
//     mayor↔menor, bajo en la 3ª). Se quedan puestas hasta tocar el centro.
//   · Modos: acorde (mientras se pulsa), rasgueo, arpegio a tempo y drone (sigue
//     sonando hasta el siguiente acorde: ideal para ministración espontánea).
//   · Suena con los sonidos y efectos del piano (mismo sonido que el piano de Pads)
//     y con ruedas de bend y modulación (ui/pkWheels.js).
// El tono sigue a la canción (o al pad que suena), o se elige a mano.
// ─────────────────────────────────────────────────────────────────────────

import * as piano from '../stems/pianoSampler.js';
import { allSounds, loadCustomSounds, soundOptionsHtml } from '../stems/pianoRig.js';
import { parseKey, diatonic, buildChord, voice, arpOrder, useFlats, keyName, noteName, VARIATIONS } from './chordPadCore.js';
import { getCurrentSong } from '../audio/trackPlayer.js';
import { getEffectiveKey } from '../data/service.js';
import { getActiveKey } from '../state/store.js';
import { pushModal } from '../ui/modalStack.js';
import { closeButton } from '../ui/components.js';
import { createWheels } from '../ui/pkWheels.js';

const PREF = 'livepads.chordPad';
const POS = 'livepads.chordPad.pos';
const ld = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const MODES = [
  { id: 'chord', name: 'Acorde', hint: 'Suena mientras lo pulsas' },
  { id: 'strum', name: 'Rasgueo', hint: 'Las notas entran una tras otra, como una guitarra' },
  { id: 'arp', name: 'Arpegio', hint: 'Notas sueltas a tempo del metrónomo mientras lo pulsas' },
  { id: 'drone', name: 'Drone', hint: 'Sigue sonando hasta el siguiente acorde (toca el mismo para pararlo)' },
];
const DIR_ANGLE = { n: -90, ne: -45, e: 0, se: 45, s: 90, sw: 135, w: 180, nw: -135 };

let prefs = { follow: true, key: 'C', mode: 'chord', bass: true, octave: 0, latin: false, ...ld(PREF, {}) };
const setPrefs = (p) => { prefs = { ...prefs, ...p }; sv(PREF, prefs); };

let overlay = null, popModal = null, wheels = null;
let variation = '';
let sounding = null;      // { idx, notes:[midi], timer }
let lastUpper = null;
const held = new Set();   // botones/teclas que mantienen el acorde

function currentKey() {
  if (prefs.follow) {
    const song = getCurrentSong();
    const k = parseKey(getEffectiveKey(song) || '') || parseKey(getActiveKey() || '');
    if (k) return k;
  }
  return parseKey(prefs.key) || { pc: 0, minor: false };
}

// ── Sonido ────────────────────────────────────────────────────────────────
function noteOn(m, vel) { piano.noteOn(m, vel, piano.RIG); }
function noteOff(m) { piano.noteOff(m); }

function stopSounding() {
  if (!sounding) return;
  if (sounding.timer) clearInterval(sounding.timer);
  for (const m of sounding.notes) noteOff(m);
  if (sounding.arpLast != null) noteOff(sounding.arpLast);
  paintPlaying(null);
  sounding = null;
}

function play(idx) {
  const key = currentKey();
  const chords = diatonic(key);
  const ch = chords[idx];
  if (!ch) return;
  // Drone: tocar el mismo acorde lo para.
  if (prefs.mode === 'drone' && sounding && sounding.idx === idx && sounding.variation === variation) { stopSounding(); return; }
  stopSounding();
  // Primera vez: el sonido aún se carga. El acorde espera y suena en cuanto esté listo
  // (si ya se soltó, suena un momento): así ningún toque se pierde.
  if (!piano.isRigLoaded()) {
    const want = pending = { idx, released: false };
    piano.loadRigSamples().catch(() => {}).then(() => {
      if (pending !== want) return;
      pending = null;
      play(idx);
      if (want.released) setTimeout(() => release(idx), 350);
    });
    return;
  }
  const c = buildChord(ch, variation, { flats: useFlats(key) });
  const v = voice(c, lastUpper, { bass: prefs.bass, octave: prefs.octave });
  lastUpper = v.upper;
  const all = (v.bass != null ? [v.bass] : []).concat(v.upper);
  sounding = { idx, variation, notes: [], timer: null, arpLast: null };
  if (prefs.mode === 'arp') {
    // Bajo sostenido + arpegio a corcheas del tempo.
    if (v.bass != null) { noteOn(v.bass, 92); sounding.notes.push(v.bass); }
    const order = arpOrder(v.upper);
    const stepMs = Math.max(90, 60000 / piano.currentBpm() / 2);
    let i = 0;
    const tick = () => {
      if (!sounding) return;
      if (sounding.arpLast != null) noteOff(sounding.arpLast);
      const n = order[i++ % order.length];
      noteOn(n, i % 4 === 1 ? 96 : 82);
      sounding.arpLast = n;
    };
    tick();
    sounding.timer = setInterval(tick, stepMs);
  } else if (prefs.mode === 'strum') {
    all.forEach((n, i) => setTimeout(() => { if (sounding && sounding.idx === idx) { noteOn(n, 100 - i * 4); } }, i * 28));
    sounding.notes = all;
  } else {
    for (const n of all) noteOn(n, n === v.bass ? 96 : 90);
    sounding.notes = all;
  }
  paintPlaying(idx, c.name);
}
let pending = null;   // acorde esperando a que cargue el sonido
function release(idx) {
  if (pending && pending.idx === idx) { pending.released = true; return; }
  // Acorde / rasgueo / arpegio: suena mientras se pulsa. Drone: sigue.
  if (prefs.mode === 'drone') return;
  if (sounding && sounding.idx === idx) stopSounding();
}

// ── Interfaz ──────────────────────────────────────────────────────────────
const KEYS12 = Array.from({ length: 12 }, (_, pc) => pc);

function build() {
  overlay = document.createElement('div');
  overlay.id = 'chordpad-overlay';
  overlay.hidden = true;
  overlay.innerHTML = `
    <div class="cp2-panel" role="dialog" aria-label="Acordes" data-lpi="chordpad">
      <div class="cp2-head" data-drag>
        <span class="cp2-dots" aria-hidden="true">⠿</span>
        <h3>Acordes</h3>
        <span class="cp2-sub" data-ref="sub"></span>
        ${closeButton({ cls: 'cp2-close' })}
      </div>
      <div class="cp2-top">
        <div class="cp2-field"><span>Tono</span>
          <div class="cp2-row">
            <select data-ref="key" aria-label="Tono"></select>
            <div class="ui-seg cp2-seg" data-ref="mm" role="group" aria-label="Mayor o menor"><button type="button" class="ui-seg-btn" data-mm="0">Mayor</button><button type="button" class="ui-seg-btn" data-mm="1">Menor</button></div>
            <label class="cp2-check" title="El tono de la canción cargada (o del pad que suena)"><input type="checkbox" class="mo-switch" data-ref="follow"> Seguir la canción</label>
          </div>
        </div>
        <div class="cp2-field"><span>Modo</span>
          <div class="ui-seg cp2-seg" data-ref="mode" role="group" aria-label="Modo">${MODES.map((m) => `<button type="button" class="ui-seg-btn" data-mode="${m.id}" title="${esc(m.hint)}">${m.name}</button>`).join('')}</div>
        </div>
        <label class="cp2-field cp2-field--sound"><span>Sonido</span><select data-ref="sound" class="pk-sound-sel cp2-sound" aria-label="Sonido"></select></label>
        <div class="cp2-field"><span>Octava</span>
          <div class="cp2-row cp2-oct"><button type="button" data-act="oct-" aria-label="Bajar octava">−</button><b data-ref="oct">0</b><button type="button" data-act="oct+" aria-label="Subir octava">+</button>
          <label class="cp2-check" title="Una nota grave del acorde (como la mano izquierda)"><input type="checkbox" class="mo-switch" data-ref="bass"> Bajo</label></div>
        </div>
      </div>
      <div class="cp2-main">
        <div class="cp2-chords" data-ref="chords"></div>
        <div class="cp2-side">
          <div class="cp2-joy" data-ref="joy" role="group" aria-label="Variaciones"></div>
          <div class="cp2-wheels" data-ref="wheels"></div>
        </div>
      </div>
      <div class="cp2-foot"><span data-ref="now" class="cp2-now">Pulsa un acorde (o las teclas 1–7)</span><button type="button" class="cp2-stop" data-act="stop">Parar</button></div>
    </div>`;
  document.body.append(overlay);
  const R = (r) => overlay.querySelector(`[data-ref="${r}"]`);
  overlay.querySelector('.cp2-close').addEventListener('click', closeChordPad);
  // Tono
  R('key').innerHTML = KEYS12.map((pc) => `<option value="${pc}">${noteName(pc, [1, 3, 6, 8, 10].includes(pc) && pc !== 6)}</option>`).join('');
  R('key').addEventListener('change', () => { const k = currentKey(); setPrefs({ follow: false, key: keyName({ pc: +R('key').value, minor: k.minor }) }); lastUpper = null; render(); });
  R('mm').addEventListener('click', (e) => { const b = e.target.closest('[data-mm]'); if (!b) return; const k = currentKey(); setPrefs({ follow: false, key: keyName({ pc: k.pc, minor: b.dataset.mm === '1' }) }); lastUpper = null; render(); });
  R('follow').addEventListener('change', () => { setPrefs({ follow: R('follow').checked }); lastUpper = null; render(); });
  R('mode').addEventListener('click', (e) => { const b = e.target.closest('[data-mode]'); if (!b) return; stopSounding(); setPrefs({ mode: b.dataset.mode }); render(); });
  R('bass').addEventListener('change', () => setPrefs({ bass: R('bass').checked }));
  R('sound').addEventListener('change', () => {
    const s = allSounds(loadCustomSounds()).find((x) => x.id === R('sound').value);
    if (s) { piano.applySound(s); piano.loadRigSamples().catch(() => {}); }
    R('sound').blur();
  });
  overlay.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'oct-') { setPrefs({ octave: Math.max(-2, prefs.octave - 1) }); lastUpper = null; render(); }
    if (a.dataset.act === 'oct+') { setPrefs({ octave: Math.min(2, prefs.octave + 1) }); lastUpper = null; render(); }
    if (a.dataset.act === 'stop') stopSounding();
  });
  // Acordes: suenan al pulsar, se sueltan al levantar.
  const chordsEl = R('chords');
  chordsEl.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-idx]');
    if (!b || e.button !== 0) return;
    e.preventDefault();
    try { b.setPointerCapture(e.pointerId); } catch (_) {}
    held.add('p' + e.pointerId);
    play(+b.dataset.idx);
    const up = () => { b.removeEventListener('pointerup', up); b.removeEventListener('pointercancel', up); held.delete('p' + e.pointerId); release(+b.dataset.idx); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  });
  // Joystick de variaciones
  const joy = R('joy');
  joy.innerHTML = `<svg viewBox="-100 -100 200 200" aria-hidden="true"><circle r="96" class="cp2-joy-ring"/></svg>
    ${VARIATIONS.map((v) => { const a = DIR_ANGLE[v.dir] * Math.PI / 180; return `<button type="button" class="cp2-var" data-var="${v.id}" style="--x:${(Math.cos(a) * 34).toFixed(1)}%;--y:${(Math.sin(a) * 34).toFixed(1)}%" aria-pressed="false">${esc(v.label)}</button>`; }).join('')}
    <button type="button" class="cp2-var cp2-var--center" data-var="" aria-pressed="true" title="Acorde normal">Normal</button>`;
  joy.addEventListener('click', (e) => {
    const b = e.target.closest('[data-var]');
    if (!b) return;
    variation = variation === b.dataset.var ? '' : b.dataset.var;
    paintVariations();
    renderChords();
  });
  // Ruedas
  wheels = createWheels({ onBend: (v) => piano.setPitchBend(v), onMod: (v) => piano.setModulation(v) });
  R('wheels').append(wheels.el);
  makeDraggable(overlay.querySelector('.cp2-panel'), overlay.querySelector('.cp2-head'));
  const pos = ld(POS, null);
  if (pos) { const p = overlay.querySelector('.cp2-panel'); p.style.left = Math.max(8, Math.min(innerWidth - 200, pos.x)) + 'px'; p.style.top = Math.max(8, Math.min(innerHeight - 120, pos.y)) + 'px'; p.style.transform = 'none'; }
  // Teclas 1–7 mientras la ventana está abierta (no al escribir en un campo).
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('keyup', onKey, true);
  // Canción nueva o pad nuevo → nuevo tono.
  window.addEventListener('livepads:track-loaded', () => { if (!overlay.hidden && prefs.follow) { lastUpper = null; render(); } });
  document.getElementById('key-grid')?.addEventListener('click', () => setTimeout(() => { if (!overlay.hidden && prefs.follow) render(); }, 60));
}

function onKey(e) {
  if (!overlay || overlay.hidden) return;
  if (e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const m = /^Digit([1-7])$/.exec(e.code) || /^Numpad([1-7])$/.exec(e.code);
  if (!m) return;
  e.preventDefault(); e.stopImmediatePropagation();   // que no toquen los pads de tono mientras tanto
  if (e.repeat) return;                                // mantener la tecla no repite el acorde
  const idx = +m[1] - 1;
  const btn = overlay.querySelector(`[data-idx="${idx}"]`);
  if (e.type === 'keydown') { held.add('k' + idx); btn?.classList.add('is-down'); play(idx); }
  else { held.delete('k' + idx); btn?.classList.remove('is-down'); release(idx); }
}

function paintVariations() {
  publishSoon();
  if (!overlay) return;
  overlay.querySelectorAll('.cp2-var').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.var === variation)));
}
function paintPlaying(idx, name) {
  publishSoon();
  if (!overlay) return;
  overlay.querySelectorAll('.cp2-chord').forEach((b) => b.classList.toggle('is-on', +b.dataset.idx === idx));
  const now = overlay.querySelector('[data-ref="now"]');
  if (now) now.textContent = idx == null ? 'Pulsa un acorde (o las teclas 1–7)' : `Suena: ${name}${prefs.mode === 'drone' ? ' · toca el mismo para pararlo' : ''}`;
}
function renderChords() {
  const key = currentKey(), flats = useFlats(key);
  overlay.querySelector('[data-ref="chords"]').innerHTML = diatonic(key).map((ch, i) => {
    const c = buildChord(ch, variation, { flats });
    return `<button type="button" class="cp2-chord${sounding && sounding.idx === i ? ' is-on' : ''}" data-idx="${i}" aria-label="${esc(c.name)} (${ch.degree})">
      <span class="cp2-chord-k">${i + 1}</span><b>${esc(c.name)}</b><small>${esc(ch.degree)}</small></button>`;
  }).join('');
}
function render() {
  publishSoon();
  if (!overlay) return;
  const R = (r) => overlay.querySelector(`[data-ref="${r}"]`);
  const key = currentKey();
  R('key').value = String(key.pc);
  R('mm').querySelectorAll('[data-mm]').forEach((b) => b.classList.toggle('is-on', (b.dataset.mm === '1') === key.minor));
  R('follow').checked = !!prefs.follow;
  R('mode').querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('is-on', b.dataset.mode === prefs.mode));
  R('bass').checked = !!prefs.bass;
  R('oct').textContent = prefs.octave > 0 ? `+${prefs.octave}` : String(prefs.octave);
  const song = getCurrentSong();
  R('sub').textContent = prefs.follow && (getEffectiveKey(song) || getActiveKey())
    ? `En ${keyName(key)}${song && getEffectiveKey(song) ? ` · ${song.title}` : ' · el pad que suena'} · con el sonido del piano`
    : `En ${keyName(key)} · con el sonido del piano`;
  const rig = piano.getRig();
  // Como en el piano: el botón muestra solo el nombre; la lista, nombre y carácter.
  R('sound').innerHTML = '<button type="button" class="pk-sound-btn"><selectedcontent></selectedcontent></button>'
    + (rig.soundId ? '' : '<option value="">Personalizado</option>') + soundOptionsHtml(loadCustomSounds(), esc);
  R('sound').value = rig.soundId || '';
  renderChords();
  paintVariations();
  wheels?.setBend(piano.getPitchBend()); wheels?.setMod(piano.getModulation());
}

function makeDraggable(panel, handle) {
  let sx = 0, sy = 0, ox = 0, oy = 0, on = false;
  handle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input, select, label')) return;
    on = true;
    const r = panel.getBoundingClientRect();
    panel.style.left = r.left + 'px'; panel.style.top = r.top + 'px'; panel.style.transform = 'none';
    sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
    try { handle.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  handle.addEventListener('pointermove', (e) => {
    if (!on) return;
    panel.style.left = Math.max(8 - panel.offsetWidth + 120, Math.min(innerWidth - 120, ox + e.clientX - sx)) + 'px';
    panel.style.top = Math.max(8, Math.min(innerHeight - 60, oy + e.clientY - sy)) + 'px';
  });
  const end = () => { if (!on) return; on = false; const r = panel.getBoundingClientRect(); sv(POS, { x: Math.round(r.left), y: Math.round(r.top) }); };
  handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
}

// ── Desde el móvil (Companion con PIN de líder) ───────────────────────────
// El móvil muestra los mismos 7 acordes y manda órdenes cortas; funciona aunque la
// ventana esté cerrada en el portátil. El teclado MIDI sigue tocando el piano a la vez.
let pubT = 0;
function publishSoon() {
  if (pubT) return;
  pubT = setTimeout(() => { pubT = 0; publishState(); }, 60);
}
function publishState() {
  const api = window.electronAPI;
  if (!api || !api.companionPublishChords) return;
  const key = currentKey(), flats = useFlats(key);
  const rig = piano.getRig();
  try {
    api.companionPublishChords({
      key: keyName(key), minor: key.minor, follow: !!prefs.follow,
      chords: diatonic(key).map((ch) => ({ name: buildChord(ch, variation, { flats }).name, degree: ch.degree })),
      variation, variations: VARIATIONS.map((v) => ({ id: v.id, label: v.label, dir: v.dir })),
      mode: prefs.mode, modes: MODES.map((m) => ({ id: m.id, name: m.name })),
      playing: sounding ? sounding.idx : null, octave: prefs.octave, bass: !!prefs.bass,
      sound: rig.soundId || '', sounds: allSounds(loadCustomSounds()).map((x) => ({ id: x.id, name: x.name })),
      bend: piano.getPitchBend(), mod: piano.getModulation(),
    });
  } catch (_) {}
}
function onRemote(c) {
  if (!c || typeof c.cmd !== 'string' || !(c.cmd.startsWith('ch-') || c.cmd === 'bend' || c.cmd === 'mod')) return;
  const arg = c.arg == null ? '' : String(c.arg);
  switch (c.cmd) {
    case 'ch-on': { const [i, v] = arg.split('|'); if (v !== undefined) variation = VARIATIONS.some((x) => x.id === v) ? v : ''; play(Math.max(0, Math.min(6, parseInt(i, 10) || 0))); paintVariations(); renderChordsSafe(); break; }
    case 'ch-off': release(Math.max(0, Math.min(6, parseInt(arg, 10) || 0))); break;
    case 'ch-stop': stopSounding(); break;
    case 'ch-var': variation = VARIATIONS.some((x) => x.id === arg) ? arg : ''; paintVariations(); renderChordsSafe(); break;
    case 'ch-mode': if (MODES.some((m) => m.id === arg)) { stopSounding(); setPrefs({ mode: arg }); render(); } break;
    case 'ch-oct': setPrefs({ octave: Math.max(-2, Math.min(2, prefs.octave + (arg === '-1' ? -1 : 1))) }); lastUpper = null; render(); break;
    case 'ch-bass': setPrefs({ bass: arg === '1' }); render(); break;
    case 'ch-key': {
      if (arg === 'follow') setPrefs({ follow: true });
      else if (parseKey(arg)) setPrefs({ follow: false, key: arg });
      lastUpper = null; render(); break;
    }
    case 'ch-sound': { const s = allSounds(loadCustomSounds()).find((x) => x.id === arg); if (s) { piano.applySound(s); piano.loadRigSamples().catch(() => {}); render(); } break; }
    case 'bend': { const v = Math.max(-1, Math.min(1, parseFloat(arg) || 0)); piano.setPitchBend(v); wheels?.setBend(v); break; }
    case 'mod': { const v = Math.max(0, Math.min(1, parseFloat(arg) || 0)); piano.setModulation(v); wheels?.setMod(v); break; }
    default: break;
  }
}
function renderChordsSafe() { if (overlay) renderChords(); }

// ── Abrir / cerrar ────────────────────────────────────────────────────────
export function openChordPad() {
  if (!overlay) build();
  if (!overlay.hidden) { closeChordPad(); return; }
  overlay.hidden = false;
  requestAnimationFrame(() => overlay.classList.add('open'));
  document.getElementById('btn-chordpad')?.setAttribute('aria-pressed', 'true');
  popModal = pushModal(() => closeChordPad());
  lastUpper = null;
  render();
  piano.loadRigSamples().catch(() => {});
}
export function closeChordPad() {
  if (!overlay || overlay.hidden) return;
  stopSounding();
  overlay.classList.remove('open');
  overlay.hidden = true;
  document.getElementById('btn-chordpad')?.setAttribute('aria-pressed', 'false');
  if (popModal) { try { popModal(); } catch (_) {} popModal = null; }
}
export function initChordPad() {
  document.getElementById('btn-chordpad')?.addEventListener('click', () => openChordPad());
  try { window.electronAPI?.onCompanionCommand?.(onRemote); } catch (_) {}
  // Los móviles reciben el estado de «Acordes» aunque la ventana no se haya abierto.
  window.addEventListener('livepads:track-loaded', () => { if (prefs.follow) { lastUpper = null; publishSoon(); } });
  document.getElementById('key-grid')?.addEventListener('click', () => setTimeout(publishSoon, 80));
  setTimeout(publishState, 2500);
  // Con el Companion encendido, el sonido se carga ya: el primer acorde desde el móvil suena al instante.
  setTimeout(async () => { try { const st = await window.electronAPI?.companionStatus?.(); if (st && st.running) piano.loadRigSamples().catch(() => {}); } catch (_) {} }, 4000);
  try { window.electronAPI?.onCompanionCommand?.(() => { if (!piano.isRigLoaded()) piano.loadRigSamples().catch(() => {}); }); } catch (_) {}
}
export const _chordPadRemote = (c) => onRemote(c);   // pruebas
// Para las pruebas.
export const _chordPadDebug = () => ({ sounding: sounding ? { idx: sounding.idx, notes: sounding.notes.slice(), variation: sounding.variation } : null, variation, prefs: { ...prefs }, key: keyName(currentKey()) });
