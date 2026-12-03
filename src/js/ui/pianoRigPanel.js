// Mesa del piano de Pads: capas del sonido (instrumento + volumen + medidor) y
// perillas de efectos y ecualización. Debajo de la barra del piano.

import * as piano from '../stems/pianoSampler.js';
import { MAX_LAYERS, layerTraits } from '../stems/pianoRig.js';
import { filterHz } from '../stems/pianoFx.js';
import { createKnob } from './pkKnob.js';

const POWER_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 3v8"/><path d="M6.4 7.4a8 8 0 1 0 11.2 0"/></svg>';

const pct = (v) => `${Math.round(v * 100)} %`;
const db = (v) => `${v > 0 ? '+' : ''}${v} dB`;
const hz = (t) => { const f = filterHz(t); return t >= 0.995 ? 'Abierto' : f >= 1000 ? `${(f / 1000).toFixed(1)} kHz` : `${Math.round(f)} Hz`; };

let lastDelayDiv = '1/8d';

// Perillas: valor ↔ efectos.
const KNOBS = [
  { k: 'reverbMix', label: 'Reverb', min: 0, max: 1, step: 0.01, def: 0.28, fmt: pct, title: 'Cantidad de reverb (la sala se elige en Efectos)' },
  { k: 'delay', label: 'Delay', min: 0, max: 1, step: 0.01, def: 0, fmt: (v) => (v ? pct(v) : 'No'), title: 'Cantidad de delay, a tempo (el tiempo y las repeticiones, en Efectos)' },
  { k: 'filter', label: 'Filtro', min: 0, max: 1, step: 0.01, def: 1, fmt: hz, title: 'Filtro pasa-bajos: gira a la izquierda para un sonido más oscuro y suave' },
  { k: 'release', label: 'Release', min: 0.25, max: 3, step: 0.05, def: 1, fmt: (v) => `×${v.toFixed(2).replace(/0$/, '')}`, title: 'Cuánto dura el sonido al soltar la tecla' },
  { k: 'comp', label: 'Compresor', min: 0, max: 1, step: 0.01, def: 0, fmt: (v) => (v ? pct(v) : 'No'), title: 'Iguala el volumen entre notas suaves y fuertes; ayuda a que el piano se oiga con la banda' },
  { k: 'low', label: 'Graves', min: -12, max: 12, step: 1, def: 0, fmt: db },
  { k: 'mid', label: 'Medios', min: -12, max: 12, step: 1, def: 0, fmt: db },
  { k: 'brightness', label: 'Agudos', min: -12, max: 12, step: 1, def: 0, fmt: db },
];

function knobValue(k, fx) {
  if (k === 'delay') return fx.delayDiv === 'off' ? 0 : fx.delayMix;
  return fx[k];
}
function knobToFx(k, v) {
  if (k !== 'delay') return { [k]: v };
  const fx = piano.getFx();
  if (v <= 0) { if (fx.delayDiv !== 'off') lastDelayDiv = fx.delayDiv; return { delayDiv: 'off' }; }
  return fx.delayDiv === 'off' ? { delayDiv: lastDelayDiv, delayMix: v } : { delayMix: v };
}

let root = null, layersEl = null, knobs = [], raf = 0, onEdit = null;

/** Monta la mesa dentro de `container`. onChange() avisa de cualquier ajuste. */
export function mountRig(container, { onChange } = {}) {
  onEdit = onChange || null;
  root = document.createElement('div');
  root.className = 'pk-rig';
  root.innerHTML = `
    <div class="pk-layers" role="group" aria-label="Capas del sonido"></div>
    <div class="pk-knobs" role="group" aria-label="Efectos y ecualización"></div>`;
  container.appendChild(root);
  layersEl = root.querySelector('.pk-layers');
  const knobsEl = root.querySelector('.pk-knobs');
  const fx = piano.getFx();
  knobs = KNOBS.map(d => {
    const kn = createKnob({
      label: d.label, min: d.min, max: d.max, step: d.step, def: d.def, title: d.title,
      value: knobValue(d.k, fx), format: d.fmt,
      onInput: (v) => { piano.setFx(knobToFx(d.k, v)); onEdit?.(); },
    });
    kn.el.dataset.k = d.k;
    knobsEl.appendChild(kn.el);
    return { d, kn };
  });
  // Separador visual entre efectos y ecualizador.
  knobsEl.children[5]?.classList.add('pk-knob--eq-start');
  renderLayers();
  window.addEventListener('lp-piano-fx', syncKnobs);
  return root;
}

export function syncKnobs() {
  const fx = piano.getFx();
  for (const { d, kn } of knobs) kn.set(knobValue(d.k, fx));
}

export function renderLayers() {
  if (!layersEl) return;
  const { layers } = piano.getRig();
  const opts = piano.instrumentOptionsHtml();
  layersEl.innerHTML = layers.map((l, i) => `
    <div class="pk-layer${l.on ? '' : ' is-off'}" data-i="${i}">
      <button type="button" class="pk-layer-on" aria-pressed="${l.on}" title="${l.on ? 'Silenciar esta capa' : 'Activar esta capa'}" aria-label="Capa ${i + 1} ${l.on ? 'activa' : 'silenciada'}">${POWER_ICON}</button>
      <select class="pk-inst pk-layer-inst" aria-label="Instrumento de la capa ${i + 1}">${opts}</select>
      <div class="pk-layer-fader">
        <input type="range" min="0" max="100" value="${Math.round(l.vol * 100)}" class="stems-range stems-range--fill" style="--fill:${Math.round(l.vol * 100)}%" aria-label="Volumen de la capa ${i + 1}">
        <span class="pk-layer-sub"><span class="pk-meter" aria-hidden="true"><i></i></span>${layerTraits(l) ? `<small class="pk-layer-trait" title="Carácter de esta capa dentro del sonido">${layerTraits(l)}</small>` : ''}</span>
      </div>
      <output class="pk-layer-pct">${Math.round(l.vol * 100)}</output>
      ${layers.length > 1 ? `<button type="button" class="pk-layer-x" title="Quitar capa" aria-label="Quitar la capa ${i + 1}">✕</button>` : '<span class="pk-layer-x-sp"></span>'}
    </div>`).join('') +
    (layers.length < MAX_LAYERS ? `<button type="button" class="pk-layer-add" title="Añadir otro instrumento que suene a la vez">+ Añadir capa</button>` : '');

  layersEl.querySelectorAll('.pk-layer').forEach(row => {
    const i = +row.dataset.i;
    const sel = row.querySelector('select');
    sel.value = layers[i].inst;
    sel.onchange = () => { update(i, { inst: sel.value }); sel.blur(); };
    row.querySelector('.pk-layer-on').onclick = () => { update(i, { on: !piano.getRig().layers[i].on }); };
    const rng = row.querySelector('input[type="range"]');
    const out = row.querySelector('output');
    rng.oninput = () => {
      rng.style.setProperty('--fill', `${rng.value}%`);
      out.textContent = rng.value;
      update(i, { vol: rng.value / 100 }, true);
    };
    row.querySelector('.pk-layer-x')?.addEventListener('click', () => {
      const ls = piano.getRig().layers; ls.splice(i, 1);
      piano.setRig({ layers: ls }); renderLayers(); onEdit?.();
    });
  });
  layersEl.querySelector('.pk-layer-add')?.addEventListener('click', () => {
    const ls = piano.getRig().layers;
    const used = new Set(ls.map(l => l.inst));
    const next = ['warmpad', 'ensemble', 'choir', 'strings', 'pad', 'rhodes', 'piano'].find(x => !used.has(x)) || 'warmpad';
    ls.push({ inst: next, vol: 0.4, on: true });
    piano.setRig({ layers: ls }); renderLayers(); onEdit?.();
  });
}

function update(i, patch, quiet) {
  const ls = piano.getRig().layers;
  ls[i] = { ...ls[i], ...patch };
  piano.setRig({ layers: ls });
  if (!quiet) renderLayers();
  onEdit?.();
}

// Medidores: solo mientras la mesa se ve.
function tick() {
  raf = 0;
  if (!root || !root.isConnected || root.offsetParent === null) return;
  const lv = piano.layerLevels();
  layersEl.querySelectorAll('.pk-layer').forEach((row, i) => {
    const v = Math.min(1, Math.sqrt((lv[i] || 0) * 4));   // ≈ escala de VU
    row.querySelector('.pk-meter > i').style.transform = `scaleX(${v.toFixed(3)})`;
  });
  raf = requestAnimationFrame(tick);
}
export function startMeters() { if (!raf) raf = requestAnimationFrame(tick); }
export function stopMeters() { if (raf) cancelAnimationFrame(raf); raf = 0; }
