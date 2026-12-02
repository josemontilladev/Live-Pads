// Paneles emergentes del piano virtual (Pads y Stems):
//   · «Efectos»: reverb (5 salas), delay a tempo y tacto del teclado (las
//     perillas de la mesa del piano llevan cantidades y ecualización).
//   · «Batería» (solo Pads): cómo se reparten las notas entre el piano y los drum pads.
// Se cuelgan del <body> (el panel del piano recorta lo que sobresale) y se
// colocan junto al botón que los abre.

import * as piano from '../stems/pianoSampler.js';
import { REVERB_TYPES, DELAY_DIVS, delaySeconds } from '../stems/pianoFx.js';
import { DRUM_ROUTES } from '../midi/drumSplitCore.js';

let pop = null;          // popover abierto
let popAnchor = null;

function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

export function closePianoPopover() {
  if (!pop) return;
  pop.remove(); pop = null;
  popAnchor?.setAttribute('aria-expanded', 'false');
  popAnchor?.classList.remove('is-open');
  popAnchor = null;
  document.removeEventListener('pointerdown', onOutside, true);
  document.removeEventListener('keydown', onKey, true);
}
function onOutside(e) { if (pop && !pop.contains(e.target) && !popAnchor?.contains(e.target)) closePianoPopover(); }
function onKey(e) { if (e.key === 'Escape' && pop) { e.stopPropagation(); closePianoPopover(); popAnchor?.focus?.(); } }

function place() {
  if (!pop || !popAnchor) return;
  const r = popAnchor.getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight;
  const vw = window.innerWidth, vh = window.innerHeight;
  let left = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2));
  // Encima del botón si cabe (el piano suele estar abajo); si no, debajo.
  // Si no cabe arriba, lo más arriba posible sin salirse por abajo.
  let top = r.top - h - 8;
  if (top < 52) top = vh - h - 8;
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(Math.max(52, top))}px`;
}

function openPopover(anchor, id, title, render) {
  if (pop && popAnchor === anchor) { closePianoPopover(); return; }
  closePianoPopover();
  pop = document.createElement('div');
  pop.className = 'pk-pop';
  pop.id = id;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', title);
  document.body.appendChild(pop);
  popAnchor = anchor;
  anchor.setAttribute('aria-expanded', 'true');
  anchor.classList.add('is-open');
  render(pop);
  place();
  document.addEventListener('pointerdown', onOutside, true);
  document.addEventListener('keydown', onKey, true);
}

const pct = (v) => Math.round(v * 100);
const secTxt = (s) => `${s.toFixed(1).replace('.', ',')} s`;

// Qué es cada sala, en palabras de músico.
const REVERB_HINT = {
  room: 'Cuarto pequeño: suena cerca y seco. Bueno con banda completa.',
  hall: 'Auditorio mediano: ambiente natural, el más versátil.',
  church: 'Iglesia: cola larga y abierta, ideal para adoración.',
  cathedral: 'Catedral: cola enorme, para pads y momentos lentos.',
  plate: 'Placa de estudio: brillante y suave, típica de baladas.',
};
// Nombre corto y figura de cada tiempo del delay.
const DIV_LABEL = { off: 'No', '1/4': '♩', '1/8d': '♪.', '1/8': '♪', '1/4d': '♩.', '1/16': '♬' };
const DIV_SUB = { off: 'sin eco', '1/4': 'negra', '1/8d': 'corch. ·', '1/8': 'corchea', '1/4d': 'negra ·', '1/16': 'semic.' };

// Curva de caída de la sala: el ancho total equivale a la catedral (6,5 s).
function reverbSvg(t, mix) {
  const W = 72, H = 22, maxSec = 6.5;
  const x0 = 2 + (t.pre / maxSec) * (W - 4) * 4;            // pre-retardo (exagerado para que se vea)
  const len = (t.sec / maxSec) * (W - 4);
  const h = 4 + 16 * Math.min(1, 0.35 + mix);
  let d = `M2 ${H} L2 ${H - h * 0.9} L${x0.toFixed(1)} ${H - h * 0.9}`;
  for (let i = 0; i <= 24; i++) {
    const f = i / 24, x = x0 + f * len;
    d += ` L${x.toFixed(1)} ${(H - h * Math.exp(-4.2 * f)).toFixed(1)}`;
  }
  d += ` L${(x0 + len).toFixed(1)} ${H} Z`;
  return `<svg class="pk-viz-rev" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${d}"/></svg>`;
}

// Línea de tiempo del delay: golpe y ecos (arriba = izquierda, abajo = derecha).
function delaySvg(fx, bpm) {
  const W = 300, H = 58, mid = H / 2, beats = 4;
  const sec = delaySeconds(fx.delayDiv, bpm);
  const beat = 60 / Math.max(30, Math.min(300, bpm || 120));
  const span = beat * beats;
  const X = (s) => 10 + (s / span) * (W - 20);
  let g = '';
  for (let b = 0; b <= beats; b++) g += `<line class="pk-viz-grid${b === 0 ? ' is-one' : ''}" x1="${X(b * beat).toFixed(1)}" x2="${X(b * beat).toFixed(1)}" y1="4" y2="${H - 4}"/>`;
  g += `<line class="pk-viz-axis" x1="6" x2="${W - 4}" y1="${mid}" y2="${mid}"/>`;
  const bar = (x, amp, side, cls) => {
    const h = Math.max(1.5, amp * (mid - 6));
    const y = side === 'L' ? mid - h : side === 'R' ? mid : mid - h;
    const hh = side === 'C' ? h * 2 : h;
    return `<rect class="${cls}" x="${(x - 2.5).toFixed(1)}" y="${y.toFixed(1)}" width="5" height="${hh.toFixed(1)}" rx="1.5"/>`;
  };
  g += bar(X(0), 1, 'C', 'pk-viz-dry');
  let echoes = 0;
  if (sec) {
    let amp = Math.min(1, 0.4 + fx.delayMix * 0.9);
    for (let n = 1; X(n * sec) < W - 6 && amp > 0.03; n++) {
      const side = fx.pingPong ? (n % 2 ? 'L' : 'R') : 'C';
      g += bar(X(n * sec), amp * (side === 'C' ? 0.5 : 1), side, 'pk-viz-echo');
      amp *= n === 1 ? Math.max(0.05, fx.delayFeedback) : fx.delayFeedback;
      echoes++;
    }
  }
  const lr = fx.pingPong && sec ? `<text x="${W - 2}" y="12" text-anchor="end">IZQ</text><text x="${W - 2}" y="${H - 4}" text-anchor="end">DER</text>` : '';
  return { svg: `<svg class="pk-viz-dly${sec ? '' : ' is-off'}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${sec ? `Eco cada ${Math.round(sec * 1000)} ms, ${echoes} repeticiones visibles` : 'Delay apagado'}">${g}${lr}</svg>`, echoes };
}

// Curva del tacto: fuerza con la que tocas → fuerza con la que suena.
function touchSvg(id) {
  const W = 26, H = 18;
  let d = '';
  for (let i = 0; i <= 12; i++) {
    const v = 1 + (126 * i) / 12;
    const o = piano.shapeVelocity(v, id) / 127;
    d += `${i ? 'L' : 'M'}${(2 + (i / 12) * (W - 4)).toFixed(1)} ${(H - 2 - o * (H - 4)).toFixed(1)}`;
  }
  return `<svg class="pk-viz-touch" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path class="pk-viz-diag" d="M2 ${H - 2}L${W - 2} 2"/><path d="${d}"/></svg>`;
}

// ── Efectos ───────────────────────────────────────────────────────
function renderFx(el) {
  const fx = piano.getFx();
  const bpm = piano.currentBpm();
  const dSec = delaySeconds(fx.delayDiv, bpm);
  const rv = REVERB_TYPES.find(r => r.id === fx.reverbType) || REVERB_TYPES[1];
  const dl = delaySvg(fx, bpm);
  el.innerHTML = `
    <div class="pk-pop-head"><span>Efectos del piano</span><button type="button" class="pk-pop-x ui-close" data-act="close" aria-label="Cerrar">✕</button></div>
    <div class="pk-pop-sec">
      <div class="pk-pop-label">Reverb <span class="pk-pop-note">el espacio donde suena</span></div>
      <div class="pk-rooms" role="group" aria-label="Tipo de reverb">
        ${REVERB_TYPES.map(r => `<button type="button" class="pk-room${fx.reverbType === r.id ? ' is-on' : ''}" data-reverb="${r.id}" aria-pressed="${fx.reverbType === r.id}" title="${esc(REVERB_HINT[r.id] || '')}">
          ${reverbSvg(r, fx.reverbType === r.id ? fx.reverbMix : 0.25)}<b>${esc(r.name)}</b><small>${secTxt(r.sec)}</small></button>`).join('')}
      </div>
      <p class="pk-pop-note pk-hint">${esc(REVERB_HINT[rv.id] || '')}</p>
      <label class="pk-row"><span>Cantidad</span><input type="range" min="0" max="100" value="${pct(fx.reverbMix)}" data-k="reverbMix" class="stems-range stems-range--fill"><output>${pct(fx.reverbMix)} %</output></label>
    </div>
    <div class="pk-pop-sec">
      <div class="pk-pop-label">Delay <span class="pk-pop-note">${dSec ? `eco cada ${Math.round(dSec * 1000)} ms · a ${Math.round(bpm)} BPM` : `repite lo que tocas, a tempo (${Math.round(bpm)} BPM)`}</span></div>
      <div class="pk-divs" role="group" aria-label="Tiempo del delay">
        ${DELAY_DIVS.map(d => `<button type="button" class="pk-div${fx.delayDiv === d.id ? ' is-on' : ''}" data-div="${d.id}" aria-pressed="${fx.delayDiv === d.id}" title="${esc(d.name)}${d.beats ? ` · ${Math.round(delaySeconds(d.id, bpm) * 1000)} ms` : ''}"><b>${DIV_LABEL[d.id] || d.name}</b><small>${DIV_SUB[d.id] || ''}</small></button>`).join('')}
      </div>
      <div class="pk-viz">${dl.svg}</div>
      <label class="pk-row${dSec ? '' : ' is-off'}"><span>Repeticiones</span><input type="range" min="0" max="85" value="${pct(fx.delayFeedback)}" data-k="delayFeedback" class="stems-range stems-range--fill"${dSec ? '' : ' disabled'}><output>${pct(fx.delayFeedback)} %</output></label>
      <label class="pk-row${dSec ? '' : ' is-off'}"><span>Cantidad</span><input type="range" min="0" max="100" value="${pct(fx.delayMix)}" data-k="delayMix" class="stems-range stems-range--fill"${dSec ? '' : ' disabled'}><output>${pct(fx.delayMix)} %</output></label>
      <label class="pk-check${dSec ? '' : ' is-off'}"><input type="checkbox" data-k="pingPong"${fx.pingPong ? ' checked' : ''}${dSec ? '' : ' disabled'}> Ida y vuelta entre izquierda y derecha</label>
    </div>
    <div class="pk-pop-sec">
      <div class="pk-pop-label">Tacto del teclado MIDI <span class="pk-pop-note">cómo responde a tu fuerza</span></div>
      <div class="pk-touches" role="group" aria-label="Tacto">
        ${piano.TOUCH_CURVES.map(c => `<button type="button" class="pk-touch${piano.getTouch() === c.id ? ' is-on' : ''}" data-touch="${c.id}" title="${esc(c.hint)}" aria-pressed="${piano.getTouch() === c.id}">${touchSvg(c.id)}<span>${esc(c.name)}</span></button>`).join('')}
      </div>
      <div class="pk-pop-note pk-hint">${esc((piano.TOUCH_CURVES.find(c => c.id === piano.getTouch()) || {}).hint || '')}</div>
      ${fixedHint()}
    </div>`;

  const rerender = () => { renderFx(el); place(); };
  // Redibuja solo los gráficos mientras se arrastra un control.
  const redraw = () => {
    const f = piano.getFx();
    const viz = el.querySelector('.pk-viz'); if (viz) viz.innerHTML = delaySvg(f, piano.currentBpm()).svg;
    const on = el.querySelector(`.pk-room[data-reverb="${f.reverbType}"] svg`);
    if (on) on.outerHTML = reverbSvg(REVERB_TYPES.find(r => r.id === f.reverbType), f.reverbMix);
  };
  el.querySelector('[data-act="close"]').onclick = () => closePianoPopover();
  el.querySelectorAll('[data-reverb]').forEach(b => b.onclick = () => { piano.setFx({ reverbType: b.dataset.reverb }); rerender(); });
  el.querySelectorAll('[data-div]').forEach(b => b.onclick = () => { piano.setFx({ delayDiv: b.dataset.div }); rerender(); });
  el.querySelectorAll('[data-touch]').forEach(b => b.onclick = () => { piano.setTouch(b.dataset.touch); rerender(); });
  el.querySelectorAll('input[type="range"][data-k]').forEach(inp => {
    inp.oninput = () => {
      const k = inp.dataset.k;
      piano.setFx({ [k]: Number(inp.value) / 100 });
      const out = inp.parentElement.querySelector('output');
      if (out) out.textContent = `${inp.value} %`;
      redraw();
    };
  });
  el.querySelector('input[data-k="pingPong"]').onchange = (e) => { piano.setFx({ pingPong: e.target.checked }); rerender(); };
}

// Teclados que mandan siempre la misma fuerza (127): aconseja «Fijo».
function fixedHint() {
  const v = piano.recentVelocities().slice(-8);
  if (v.length < 8 || piano.getTouch() === 'fixed') return '';
  if (Math.max(...v) - Math.min(...v) > 2) return '';
  return `<p class="pk-pop-note pk-warn">Tu teclado está enviando siempre la misma fuerza (${v[0]}). Elige «Fijo» para que el piano no suene siempre al máximo.</p>`;
}

/** Abre/cierra un panel emergente propio junto a `anchor` (lo usa «Guardar» del piano). */
export function togglePianoPopover(anchor, id, title, render) { openPopover(anchor, id, title, render); }
export function placePianoPopover() { place(); }

export function toggleFxPopover(anchor) { openPopover(anchor, 'pk-pop-fx', 'Efectos del piano', renderFx); }

// ── Batería ───────────────────────────────────────────────────────
export function toggleDrumsPopover(anchor, { get, set }) {
  const render = (el) => {
    const cur = get();
    el.innerHTML = `
      <div class="pk-pop-head"><span>Batería con el piano</span><button type="button" class="pk-pop-x ui-close" data-act="close" aria-label="Cerrar">✕</button></div>
      <p class="pk-pop-intro">Toca el piano y los drum pads a la vez con tu teclado MIDI. Suena el kit elegido en Pads.</p>
      <div class="pk-opts" role="radiogroup" aria-label="Reparto de notas">
        ${DRUM_ROUTES.map(r => `
          <label class="pk-opt${cur === r.id ? ' is-on' : ''}">
            <input type="radio" name="pk-drums" value="${r.id}"${cur === r.id ? ' checked' : ''}>
            <span class="pk-opt-txt"><b>${esc(r.name)}</b><small>${esc(r.hint)}</small></span>
          </label>`).join('')}
      </div>
      <p class="pk-pop-note">Para elegir qué pad del teclado toca cada sonido, usa «Aprender MIDI» con el piano cerrado.</p>`;
    el.querySelector('[data-act="close"]').onclick = () => closePianoPopover();
    el.querySelectorAll('input[name="pk-drums"]').forEach(inp => inp.onchange = () => { set(inp.value); render(el); place(); });
  };
  openPopover(anchor, 'pk-pop-drums', 'Batería con el piano', render);
}

window.addEventListener('resize', () => place());
