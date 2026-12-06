// MIDI input + learn-mode click interceptor.
//
// Two responsibilities, glued together because they share the learn-mode
// state machine:
//
//   1. Listen to incoming MIDI messages (NoteOn / CC). For learn-mode,
//      capture the next event as the mapping for the pending target.
//      Otherwise dispatch through the user's saved mappings (pads,
//      drums, transport, …), or fall back to a hardcoded note→pad map.
//
//   2. Listen to clicks anywhere in the document while learn-mode is
//      active, identify the clicked control, and mark it as the next
//      mapping target.
//
// State (`isMidiLearnMode`, `midiLearnTarget`, `kitBankIdx`, `useFlats`)
// lives in the central store. The app.js-local callbacks we accept as
// deps are the transport functions that haven't been extracted yet.

import { q } from '../utils/dom.js';
import { KIT_BANKS } from '../data/banks.js';
import { addMapping, getMapping, getMidiMap, deleteMapping, getMidiScope, flushMidiSync } from './midiMap.js';

// The Stems workspace registers its own MIDI message handler here. When the
// active scope is 'stems', raw MIDI is delegated to it (Pads logic is skipped
// entirely), so the two workspaces have totally independent mappings.
let stemsMidiHandler = null;
export function setStemsMidiHandler(fn) { stemsMidiHandler = fn; }

// El piano virtual de Stems registra aquí un handler de NOTAS (on/off). Cuando
// está activo y el scope es 'stems', las notas se enrutan al piano (tocar +
// grabar) en vez del learn/mapeo; los CC (faders, etc.) siguen su curso normal.
let stemsNoteHandler = null;
export function setStemsNoteHandler(fn) { stemsNoteHandler = fn; }

// Igual pero para el piano de la pantalla de PADS: cuando está abierto, las
// notas (y el sustain CC64) del controlador van al piano en vez de a los
// pads/mapeos. null = piano cerrado.
let padsNoteHandler = null;
export function setPadsNoteHandler(fn) { padsNoteHandler = fn; }

// Piano + batería a la vez: modo de reparto de las notas (drumSplitCore.js).
const DRUM_ROUTE_KEY = 'livepads.piano.drums';
let drumRoute = 'pads';
try { const v = localStorage.getItem(DRUM_ROUTE_KEY); if (DRUM_ROUTES.some(r => r.id === v)) drumRoute = v; } catch (_) {}
export function getDrumRoute() { return drumRoute; }
export function setDrumRoute(id) {
  if (!DRUM_ROUTES.some(r => r.id === id)) return;
  drumRoute = id;
  try { localStorage.setItem(DRUM_ROUTE_KEY, id); } catch (_) {}
}
let hitPad = () => {};   // lo fija bindMidiHandlers (necesita el engine)
/** Kit de batería activo (el de la pantalla de Pads). */
export function currentKit() { return KIT_BANKS[getKitBankIdx()] || null; }
/** Toca el drum pad del kit activo que corresponde a una nota GM de batería. */
export function hitGmDrum(gm, velocity) {
  const pad = gmDrumPad(currentKit(), gm);
  if (pad) hitPad(pad, velocity);
  return !!pad;
}
import { servicePrevSong, serviceNextSong } from '../data/service.js';
import { resolveDrumPad } from '../ui/drumGrid.js';
import { DRUM_ROUTES, routeById, routeNote, splitToGm, gmDrumPad } from './drumSplitCore.js';
import { extraButtonFor, clickExtraButton, extraButtonLabel } from './extraButtons.js';
import {
  getKitBankIdx,
  getIsMidiLearnMode, setIsMidiLearnMode,
  getMidiLearnTarget, setMidiLearnTarget,
} from '../state/store.js';

/**
 * @param {Object} deps
 *   - getEngine             () => SynthEngine
 *   - onKeyClick            (key) — trigger a pad key (e.g. 'C', 'G#')
 *   - toggleMetro           ()    — toggle metronome run/stop
 *   - triggerMasterPlayPause ()   — master play/pause (track or pad fallback)
 *   - triggerMasterStop      ()   — master stop
 */
export function bindMidiHandlers(deps) {
  const engine = deps.getEngine();

  // Golpe de un drum pad: audio primero (sin latencia añadida) y luego el destello.
  hitPad = (pad, vel) => {
    if (!engine.playCustomDrum(pad.id, pad.id, vel)) engine.playDrum(pad.type, pad.id, vel);
    const btn = q(`.drum-btn[data-drum="${pad.id}"]`);
    if (btn) { btn.classList.add('hit'); setTimeout(() => btn.classList.remove('hit'), 120); }
  };

  // Guarantee the mapping survives an app close: the per-assignment async save
  // can be dropped if the window tears down right after mapping. A synchronous
  // flush on beforeunload writes the final state to disk before exit.
  window.addEventListener('beforeunload', () => { flushMidiSync(); });

  // Re-escaneo manual del MIDI (clic en el pill / botón de ajustes). Pide un
  // MIDIAccess fresco y re-liga; avisa el resultado. Cubre el "a veces no lo
  // reconoce" cuando el handle viejo no ve el controlador o lo tenía otra app.
  let rescanning = false;
  const rescanMidi = async () => {
    if (rescanning) return;
    rescanning = true;
    window.showToast?.('Buscando controladores MIDI…', 'info');
    try {
      const r = await engine.rescanMIDI?.();
      if (r && r.ok && r.count > 0) {
        window.showToast?.(`MIDI reconectado: ${r.count} controlador${r.count > 1 ? 'es' : ''}.`, 'success');
      } else if (r && r.ok) {
        window.showToast?.('No se detectó ningún controlador. Si está enchufado, ciérralo en otras apps (DAW/utilidad del controlador) y reintenta.', 'warning');
      } else {
        window.showToast?.('No se pudo acceder al MIDI. Reintenta o reinicia la app.', 'error');
      }
    } finally { rescanning = false; }
  };
  // Expuesto para un botón "Reconectar MIDI" en Ajustes (afordancia siempre visible).
  window.__livepadsRescanMidi = rescanMidi;

  // Render the device-name pill in the topbar. Hidden when no MIDI device
  // is connected (or before MIDI access resolves on app boot).
  let midiEverConnected = false;
  const renderDevicePill = (names, evt) => {
    // Avisa a Ajustes para que repueble el selector de controlador.
    try { window.dispatchEvent(new Event('livepads:midi-devices')); } catch (_) {}
    const pill = q('#midi-status-pill');
    // Aviso de conexión/desconexión de un controlador (no en el arranque, solo
    // en cambios reales mientras se usa la app).
    const port = evt && evt.port;
    if (port && port.type === 'input') {
      if (port.state === 'disconnected') window.showToast?.(`⚠️ MIDI desconectado: ${port.name || 'controlador'}`, 'warning');
      else if (port.state === 'connected') window.showToast?.(`MIDI conectado: ${port.name || 'controlador'}`, 'success');
    }
    if (!pill) return;
    const has = names && names.length > 0;
    if (has) midiEverConnected = true;
    pill.classList.remove('midi-status-pill--alert');
    if (!has) {
      // Si hubo un controlador y ahora no queda ninguno, dejamos un aviso ROJO
      // PERSISTENTE en el topbar (el toast se va en segundos; en vivo se perdía).
      // Clic para descartarlo. Vuelve al estado normal al reconectar.
      if (midiEverConnected) {
        pill.classList.add('midi-status-pill--alert');
        pill.textContent = 'MIDI desconectado';
        pill.title = 'Se desconectó tu controlador. Clic para reconectar (re-escanea).';
        pill.classList.remove('hidden');
        pill.style.cursor = 'pointer';
        pill.onclick = rescanMidi;   // clic → re-escanear (mejor que solo ocultar)
      } else {
        pill.classList.add('hidden');
        pill.textContent = '';
      }
      return;
    }
    pill.style.cursor = 'pointer';
    pill.onclick = rescanMidi;        // clic en el pill → re-escanear puertos
    const label = names.length === 1 ? names[0] : `${names[0]} +${names.length - 1}`;
    pill.textContent = label;
    pill.title = names.join(' • ') + ' — clic para reconectar';
    pill.classList.remove('hidden');
  };

  // Remove every MIDI mapping that points to the same target so a function
  // can only live on ONE controller key. Drum-aware: legacy entries keyed by
  // type/id that resolve to the same pad are cleared too.
  const clearMidiMappingsForTarget = (target) => {
    const map = getMidiMap();
    const kit = KIT_BANKS[getKitBankIdx()];
    const targetPad = (target.action === 'drum') ? resolveDrumPad(kit, target.id) : null;
    for (const key of Object.keys(map)) {
      if (key.startsWith('kbd_')) continue; // keyboard mappings are separate
      const m = map[key];
      if (!m) continue;
      let same = (m.action === target.action && m.id === target.id);
      if (!same && targetPad && m.action === 'drum') {
        const mPad = resolveDrumPad(kit, m.id);
        if (mPad && mPad.id === targetPad.id) same = true;
      }
      if (same) deleteMapping(key);
    }
  };

  // Controlador elegido en Ajustes (solo local: el id del puerto es de esta
  // maquina). Se aplica antes de ligar, para no escuchar puertos que el usuario
  // descarto a proposito.
  try {
    const savedInput = localStorage.getItem('livepads-midi-input');
    if (savedInput) engine.setMidiInput?.(savedInput);
  } catch (_) {}

  const onMidi = msg => {
    const [cmd, data1, data2] = msg.data;
    // Mensajes de sistema (reloj 0xF8, active sensing 0xFE…): no llevan nada que mapear.
    if (cmd >= 0xF0) return;
    const isNoteOn = cmd >= 144 && cmd <= 159;
    const isNoteOff = cmd >= 128 && cmd <= 143;
    const isCC = cmd >= 176 && cmd <= 191;
    // Program Change (pedaleras y controladores de pie): un solo dato, siempre «pulsado».
    const isPC = cmd >= 192 && cmd <= 207;

    // Pitch bend (0xE0): 14 bits, centro 8192 → -1..1. Solo lo usa el piano.
    const isBend = cmd >= 224 && cmd <= 239;
    const bendNorm = isBend ? ((data2 << 7 | data1) - 8192) / 8192 : 0;

    // Stems workspace owns its own (independent) MIDI map + handling.
    if (getMidiScope() === 'stems') {
      if (isBend) { if (stemsNoteHandler) stemsNoteHandler('bend', 0, bendNorm); return; }
      // Piano activo: pedal de sustain (CC64) → al piano antes que el learn.
      if (isCC && data1 === 64 && stemsNoteHandler) {
        stemsNoteHandler('sustain', 64, data2);
        return;
      }
      // Piano activo: las notas (on/off, o noteOn velocity 0 = off) van al piano.
      if ((isNoteOn || isNoteOff) && stemsNoteHandler) {
        const type = (isNoteOn && data2 > 0) ? 'on' : 'off';
        stemsNoteHandler(type, data1, data2);
        return;
      }
      // Resto (CC para faders/mapeos, o notas para learn) → handler de Stems.
      if (isNoteOn || isCC) {
        if (stemsMidiHandler) stemsMidiHandler(cmd, data1, data2);
      }
      return;
    }

    // Piano de Pads abierto (y NO en modo learn): las notas y el sustain van al
    // piano. Excepción: el control mapeado a "mostrar/ocultar piano" cae al flujo
    // de mapeo (así una nota/botón asignada para abrir el piano también lo cierra
    // estando abierto, en vez de tocar una nota).
    // Con el piano abierto, la batería sigue sonando: según el modo elegido en el
    // panel (drumSplitCore.js), los pads del controlador (canal 10), las notas
    // asignadas a un drum pad y, si se quiere, la mano izquierda van a la batería.
    if (padsNoteHandler && !getIsMidiLearnMode()) {
      if (isBend) { padsNoteHandler('bend', 0, bendNorm); return; }
      // Program Change sin asignar (no es de una pedalera aprendida): cambia el
      // sonido del piano, como en un teclado de escenario.
      if (isPC && !getMapping(`pc_${data1}`, null)) { padsNoteHandler('program', data1, 0); return; }
      const mk = isCC ? `cc_${data1}` : `note_${data1}`;
      const m = getMapping(mk, data1);
      const isToggle = !!(m && m.action === 'toggle_piano');
      if (!isToggle) {
        if (isCC && data1 === 64) { padsNoteHandler('sustain', 64, data2); return; }
        // Rueda de modulación del controlador (CC 1): vibrato del piano.
        if (isCC && data1 === 1 && !m) { padsNoteHandler('mod', 1, data2); return; }
        if (isNoteOn || isNoteOff) {
          const channel = cmd & 0x0f;
          const on = isNoteOn && data2 > 0;
          const dest = routeNote({ route: drumRoute, channel, note: data1, mapping: m });
          if (dest === 'piano') { padsNoteHandler(on ? 'on' : 'off', data1, data2); return; }
          if (!on) return;   // la batería no usa note off
          // Nota asignada a algo con «Aprender MIDI» (drum pad u otra función de
          // los pads del controlador): sigue el flujo normal de mapeos de abajo.
          const ownMapping = m && (m.ch == null || m.ch === channel) && (m.action === 'drum' || channel === 9);
          if (!ownMapping) {
            const r = routeById(drumRoute);
            const gm = channel === 9 ? data1 : splitToGm(data1, r.split || 0);
            if (gm != null) hitGmDrum(gm, data2);
            return;
          }
        }
      }
    }

    if (!isNoteOn && !isCC && !isPC) return;
    const mapKey = isPC ? `pc_${data1}` : isCC ? `cc_${data1}` : `note_${data1}`;
    const pressed = isPC || data2 > 0;

    if (getIsMidiLearnMode() && getMidiLearnTarget()) {
      if (pressed) {
        const target = getMidiLearnTarget();
        // STRICT uniqueness, both directions:
        //  • one function = one MIDI control → clear any MIDI key already
        //    pointing to this target (incl. legacy drum entries that resolve
        //    to the same pad).
        //  • one MIDI control = one function → addMapping overwrites whatever
        //    this key previously triggered.
        clearMidiMappingsForTarget(target);
        // Las notas guardan su canal: con el piano abierto, así se distingue un
        // pad del controlador de una tecla con el mismo número de nota.
        addMapping(mapKey, isNoteOn ? { ...target, ch: cmd & 0x0f } : target);
        q('#midi-learn-overlay').innerHTML = `✅ ¡Asignado y guardado! Selecciona otro control o sal.`;
        setMidiLearnTarget(null);
      }
      return;
    }

    // (el respaldo por número suelto es de mapeos antiguos de notas; no aplica a Program Change)
    const mapping = getMapping(mapKey, isPC ? null : data1);
    if (mapping) {
      if (mapping.action === 'slider') {
        if (isPC) return;
        const sliderEl = q('#' + mapping.id);
        if (sliderEl) {
          const min = parseFloat(sliderEl.min) || 0;
          const max = parseFloat(sliderEl.max) || 100;
          sliderEl.value = min + ((data2 / 127) * (max - min));
          sliderEl.dispatchEvent(new Event('input', { bubbles: true }));
        }
        return;
      }

      if (pressed) {
        if (mapping.action === 'pad') {
          deps.onKeyClick(mapping.id);
        } else if (mapping.action === 'drum') {
          const kit = KIT_BANKS[getKitBankIdx()];
          if (!kit) return;
          // Resolve by slot (kit-agnostic) with legacy id/type fallback.
          const pad = resolveDrumPad(kit, mapping.id);
          // Con la fuerza del golpe (velocity) si es una nota.
          if (pad) hitPad(pad, isNoteOn ? data2 : undefined);
        } else if (mapping.action === 'metro') {
          deps.toggleMetro();
        } else if (mapping.action === 'play_seq') {
          // El botón Play respeta la fuente seleccionada (desacoplado). Cae al
          // maestro si por alguna razón no llegó la dep nueva.
          (deps.triggerSourcePlayPause || deps.triggerMasterPlayPause)();
        } else if (mapping.action === 'toggle_seq_only') {
          // Botón dedicado: reproduce/pausa SOLO la secuencia (sin tocar pad/click).
          deps.toggleSequenceOnly && deps.toggleSequenceOnly();
        } else if (mapping.action === 'stop_seq') {
          deps.triggerMasterStop();
        } else if (mapping.action === 'loop_seq') {
          const btn = q('#tp-loop-btn'); if (btn) btn.click();
        } else if (mapping.action === 'restart_seq') {
          const btn = q('#tp-restart-btn'); if (btn) btn.click();
        } else if (mapping.action === 'autoadvance_seq') {
          const btn = q('#tp-autoadvance-btn'); if (btn) btn.click();
        } else if (mapping.action === 'close_seq') {
          const btn = q('#tp-close-btn'); if (btn) btn.click();
        } else if (mapping.action === 'metro_mult') {
          // Multiplicador del metrónomo (1x / 2x). id = '1' o '2'.
          const b = q('#btn-mult-' + mapping.id); if (b) b.click();
        } else if (mapping.action === 'prev_song') {
          servicePrevSong();
        } else if (mapping.action === 'next_song') {
          serviceNextSong();
        } else if (mapping.action === 'source') {
          // Selector de fuente del banner: sequence / click / reference.
          if (deps.selectSource) deps.selectSource(mapping.id);
        } else if (mapping.action === 'toggle_piano') {
          deps.togglePadsPiano?.();
        } else if (mapping.action === 'toggle_metronome') {
          // Import dinámico para no acoplar el módulo MIDI al metrónomo.
          import('../ui/metronomeModal.js')
            .then(m => m.isMetronomeModalOpen() ? m.closeMetronomeModal() : m.openMetronomeModal())
            .catch(() => {});
        } else if (mapping.action === 'pitch_up') {
          q('#tp-pitch-up')?.click();   // transponer la pista +1 semitono
        } else if (mapping.action === 'pitch_down') {
          q('#tp-pitch-down')?.click(); // transponer la pista −1 semitono
        } else if (mapping.action === 'button') {
          clickExtraButton(mapping.id); // tempo, tap, silenciar, letra… (extraButtons.js)
        }
      }
      return;
    }

    // No hardcoded/default fallback: an unmapped MIDI control does NOTHING.
    // Only the user's explicit mappings ever trigger anything — no phantom
    // pads/drums from notes the controller happens to emit.
  };
  engine.initMIDI(onMidi, renderDevicePill);
  // Entrada MIDI simulada (pruebas y soporte): __lpMidiIn([0x99, 36, 100]).
  window.__lpMidiIn = (bytes) => onMidi({ data: Uint8Array.from(bytes) });

  // Midi Learn click intercept — while learn-mode is on, the first click
  // on any mappable control marks it as the next target; the next MIDI
  // event completes the mapping.
  document.addEventListener('click', (e) => {
    if (!getIsMidiLearnMode()) return;
    // In Stems, the Stems workspace handles its own learn-target capture.
    if (getMidiScope() === 'stems' && !e.target.closest('#midi-learn-overlay')) return;

    if (e.target.closest('#midi-learn-overlay')) {
      setIsMidiLearnMode(false);
      q('#midi-learn-overlay').style.display = 'none';
      setMidiLearnTarget(null);
      document.body.classList.remove('midi-learning');
      e.stopPropagation(); e.preventDefault();
      return;
    }

    const keyBtn    = e.target.closest('.key-btn');
    const drumBtn   = e.target.closest('.drum-btn');
    // The tile's own volume slider maps to the canonical per-pad slider, so
    // existing "dvol-*" mappings keep working and the tile mirrors them.
    const drumTileVol = e.target.closest('.drum-tile-vol');
    const metroBtn  = e.target.closest('#btn-metro-main');
    const playSeqBtn = e.target.closest('#tp-play-btn');
    const seqOnlyBtn = e.target.closest('#tp-seqonly-btn');
    const stopSeqBtn = e.target.closest('#tp-stop-btn');
    const restartBtn = e.target.closest('#tp-restart-btn');
    const loopBtn   = e.target.closest('#tp-loop-btn');
    const autoAdvBtn = e.target.closest('#tp-autoadvance-btn');
    const closeBtn  = e.target.closest('#tp-close-btn');
    const prevBtn   = e.target.closest('#btn-service-prev');
    const nextBtn   = e.target.closest('#btn-service-next');
    const sourceBtn = e.target.closest('.source-seg-btn');
    const pianoBtn  = e.target.closest('#btn-piano-pads');
    const metroModalBtn = e.target.closest('#btn-metro-pads');
    const mult1Btn  = e.target.closest('#btn-mult-1');
    const mult2Btn  = e.target.closest('#btn-mult-2');
    const pitchUpBtn   = e.target.closest('#tp-pitch-up');
    const pitchDownBtn = e.target.closest('#tp-pitch-down');
    // La perilla de paneo (flatKnobs.js) es otro mando del mismo deslizador.
    const knob      = e.target.closest('.flat-knob');
    const knobInput = knob && knob.previousElementSibling && knob.previousElementSibling.matches('input[type="range"]') ? knob.previousElementSibling : null;
    const slider    = knobInput || e.target.closest('input[type="range"]');
    const extraBtn  = extraButtonFor(e.target);

    let target = null;
    if (keyBtn)        target = { action: 'pad',       id: keyBtn.dataset.key };
    else if (drumTileVol && drumBtn) target = { action: 'slider', id: 'dvol-' + drumBtn.dataset.drum };
    else if (drumBtn)  target = { action: 'drum',      id: drumBtn.dataset.slot };
    else if (metroBtn) target = { action: 'metro' };
    else if (playSeqBtn) target = { action: 'play_seq' };
    else if (seqOnlyBtn) target = { action: 'toggle_seq_only' };
    else if (stopSeqBtn) target = { action: 'stop_seq' };
    else if (restartBtn) target = { action: 'restart_seq' };
    else if (loopBtn)  target = { action: 'loop_seq' };
    else if (autoAdvBtn) target = { action: 'autoadvance_seq' };
    else if (closeBtn) target = { action: 'close_seq' };
    else if (prevBtn)  target = { action: 'prev_song' };
    else if (nextBtn)  target = { action: 'next_song' };
    else if (sourceBtn) target = { action: 'source', id: sourceBtn.dataset.source };
    else if (pianoBtn) target = { action: 'toggle_piano' };
    else if (metroModalBtn) target = { action: 'toggle_metronome' };
    else if (mult1Btn) target = { action: 'metro_mult', id: '1' };
    else if (mult2Btn) target = { action: 'metro_mult', id: '2' };
    else if (pitchUpBtn) target = { action: 'pitch_up' };
    else if (pitchDownBtn) target = { action: 'pitch_down' };
    else if (slider && slider.id) target = { action: 'slider', id: slider.id };
    else if (extraBtn) target = { action: 'button', id: extraBtn };
    else return; // unmappable

    e.stopPropagation();
    e.preventDefault();
    setMidiLearnTarget(target);
    const what = target.action === 'button' ? extraButtonLabel(target.id) : `${target.action.toUpperCase()} ${target.id || ''}`;
    q('#midi-learn-overlay').innerHTML = `Esperando MIDI para: <b>${what}</b>... Toca tu controlador.`;
  }, true);
}
