// ─────────────────────────────────────────────────────────────────────────
// Guitarra y bajo: panel flotante (como la Caja de ritmos) que sigue la canción que suena.
//  · Arriba: la sección que suena (con su avance), tono, BPM, compás y cejilla.
//  · Guitarra: el compás actual y el siguiente con sus acordes, el rasgueo por corcheas
//    (↓ ↑ ×, se cambia con un clic; por canción o solo para ese tipo de sección), la línea
//    que avanza, los diagramas del acorde actual y el siguiente, una tablatura para riffs
//    (se escribe a mano) y los siguientes 4 compases.
//  · Bajo: la línea de bajo sacada de la pista de bajo separada (IA) en tablatura de 4
//    cuerdas, corregible a mano.
// Los datos van en la canción (song.guitar) y por tipo de pista: los compases de la
// secuencia y del original no coinciden.
// ─────────────────────────────────────────────────────────────────────────

import { getCurrentSong, getTrackAudio, getCurrentType } from '../audio/trackPlayer.js';
import { getSongs } from '../state/store.js';
import { markersFor } from '../data/markers.js';
import { getEffectiveKey } from '../data/service.js';
import { pushModal } from '../ui/modalStack.js';
import { libSongFor } from '../live/bandNotes.js';
import { bestCapo, capoShape } from '../utils/capo.js';
import {
  buildBars, barIndexAt, beatPos, timeAtPos, chordsInBars, PATTERNS, patternFor, nextSlot, normSection,
  setTabCell, bassToTab, GUITAR_NAMES, BASS_NAMES,
} from './guitarCore.js';

const POS_KEY = 'livepads.guitarTool.pos', TAB_KEY = 'livepads.guitarTool.tab';
const GUITAR_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.9 12.1l4.5-4.5"/><path d="M20.1 2.3a1 1 0 0 0-1.4 0l-1.1 1.1A2 2 0 0 0 17 4.8v1.4a2 2 0 0 1-.6 1.4 2 2 0 0 1 1.4-.6h1.4a2 2 0 0 0 1.4-.6l1.1-1.1a1 1 0 0 0 0-1.4z"/><path d="M6 16l2 2"/><path d="M8.2 9.9C8.7 8.8 9.8 8 11 8c2.8 0 5 2.2 5 5 0 1.2-.8 2.3-1.9 2.8l-.9.4A2 2 0 0 0 12 18a4 4 0 0 1-4 4c-3.3 0-6-2.7-6-6a4 4 0 0 1 4-4 2 2 0 0 0 1.8-1.2z"/><circle cx="11.5" cy="12.5" r=".6" fill="currentColor"/></svg>';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ld = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };

let ov = null, panel = null, popModal = null, raf = 0;
let S = null;   // { song, type, audio, bars, chords, secs, bpb, bpm, status, sig }
let view = ld(TAB_KEY, 'guitar');
let editCell = null;   // { lane: 'guitar'|'bass', bar, p, s }
let lastBar = -2, lastSig = '';
let bassJob = null;

// ── Datos de la canción ─────────────────────────────────────────────────
const gdata = () => { const s = S && S.song; if (!s) return {}; if (!s.guitar || typeof s.guitar !== 'object') s.guitar = {}; return s.guitar; };
function save() {
  const s = S && S.song;
  if (!s) return;
  const lib = libSongFor(s);
  if (lib && lib !== s) lib.guitar = s.guitar;
  try { window.electronAPI?.saveGiSetlist?.(getSongs()); } catch (_) {}
  window.dispatchEvent(new CustomEvent('livepads:cloud-dirty'));
}
const tabOf = (lane) => { const g = gdata(); const k = lane === 'bass' ? 'bass' : 'tab'; g[k] = g[k] || {}; if (lane === 'bass') return (g.bass[S.type] && g.bass[S.type].events) || []; return g.tab[S.type] || []; };
function setTab(lane, events) {
  const g = gdata();
  if (lane === 'bass') { g.bass = g.bass || {}; g.bass[S.type] = { ...(g.bass[S.type] || {}), events, edited: true }; }
  else { g.tab = g.tab || {}; g.tab[S.type] = events; }
  save();
}

// ── Preparar la canción que suena ───────────────────────────────────────
async function prepare() {
  const song = getCurrentSong(), audio = getTrackAudio(), type = getCurrentType();
  if (!song || !audio || !audio.buffer) { S = { status: 'Carga una canción con su pista (secuencia u original): aquí aparecen sus acordes, el rasgueo y el bajo, siguiéndola mientras suena.' }; render(true); return; }
  const mine = { song, type, audio, bars: [], chords: [], secs: [], bpb: 4, bpm: 0, status: 'Buscando los compases y los acordes…' };
  S = mine; lastBar = -2; render(true);
  const buffer = audio.buffer, dur = buffer.duration;
  let grid = null;
  try {
    const B = await import('../analysis/beatGrid.js');
    const r = await B.analyzeBeats(buffer, B.trackKey(song, type, buffer));
    grid = B.gridFrom(r);
  } catch (_) {}
  if (!grid) {
    // Sin el modelo de pulsos: el BPM y el compás de la canción.
    const bpm = Number(song.bpm) || 0, bpb = parseInt(String(song.timeSig || '4/4'), 10) || 4;
    if (bpm > 0) grid = { beatSec: 60 / bpm, beatsPerBar: bpb, bpm, off: 0 };
  }
  if (S !== mine) return;
  if (!grid) { mine.status = 'No se pudieron sacar los compases de esta pista (y la canción no tiene BPM).'; render(true); return; }
  mine.bars = buildBars(grid, dur);
  mine.bpb = grid.beatsPerBar || 4;
  mine.bpm = Math.round(grid.bpm || 60 / grid.beatSec);
  mine.secs = (markersFor(song, type) || []).filter((m) => m && Number.isFinite(m.t)).sort((a, b) => a.t - b.t);
  mine.status = 'Buscando los acordes…'; render(true);
  try {
    const L = await import('../ui/chordLane.js');
    const r = await L.laneSegments((p) => { if (S === mine) { mine.status = `Detectando los acordes… ${Math.round(p * 100)} %`; render(true); } });
    if (S !== mine) return;
    mine.chords = r ? chordsInBars(mine.bars, r.segs) : mine.bars.map(() => []);
    mine.status = r ? '' : 'No se pudieron detectar los acordes: el rasgueo y el bajo funcionan igual.';
  } catch (_) { mine.chords = mine.bars.map(() => []); mine.status = ''; }
  render(true);
}

// ── Dibujo ──────────────────────────────────────────────────────────────
const ARROW = {
  D: '<svg viewBox="0 0 20 28" aria-hidden="true"><path d="M10 3v19M4 16l6 7 6-7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  U: '<svg viewBox="0 0 20 28" aria-hidden="true"><path d="M10 25V6M4 12l6-7 6 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  X: '<svg viewBox="0 0 20 28" aria-hidden="true"><path d="M5 9l10 10M15 9 5 19" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  '': '<i class="gb-rest"></i>',
};
const SLOT_TITLE = { D: 'Abajo', U: 'Arriba', X: 'Apagado (chasquido)', '': 'Nada' };
const beatLabels = (n) => Array.from({ length: n * 2 }, (_, i) => (i % 2 ? '&' : String(i / 2 + 1)));

function sectionAt(t) {
  let cur = null, next = null;
  for (const m of S.secs) { if (m.t <= t + 0.05) cur = m; else { next = m; break; } }
  return { cur, next };
}
function capoInfo() {
  const g = gdata();
  const key = (S.song && (getEffectiveKey(S.song) || S.song.key)) || '';
  if (g.capo === 'auto' || g.capo == null) { const b = bestCapo(key); return { capo: b ? b.capo : 0, shape: b ? b.shape : '', auto: true }; }
  return { capo: Number(g.capo) || 0, shape: '', auto: false };
}
const shapeName = (name, ci) => (ci.capo ? capoShape(name, ci.capo, ci.shape) : name);

function barHtml(bi, lane, cur) {
  const bar = S.bars[bi];
  if (!bar) return '<div class="gb-bar is-empty"></div>';
  const n = S.bpb, ch = S.chords[bi] || [], ci = capoInfo();
  const { cur: sec } = sectionAt(bar.s + 0.05);
  const chordRow = ch.map((c) => `<span class="gb-ch${c.carried ? ' is-carried' : ''}" style="left:${(c.at / n) * 100}%" data-seek="${timeAtPos(bar, c.at)}" title="${esc(c.name)}${ci.capo ? ` (con cejilla ${ci.capo}: forma de ${esc(shapeName(c.name, ci))})` : ''}">${esc(ci.capo ? shapeName(c.name, ci) : c.name)}</span>`).join('');
  let body = '';
  if (lane === 'guitar') {
    const slots = patternFor(gdata(), sec && sec.label, n);
    body += `<div class="gb-strum" style="--n:${slots.length}">${slots.map((v, k) => `<button type="button" class="gb-slot${v ? ' is-' + v : ''}" data-slot="${k}" data-bar="${bi}" title="${SLOT_TITLE[v || '']} · clic para cambiar">${ARROW[v || '']}</button>`).join('')}</div>`;
    body += `<div class="gb-beats" style="--n:${n * 2}">${beatLabels(n).map((l) => `<span${l === '&' ? ' class="is-and"' : ''}>${l}</span>`).join('')}</div>`;
    if (gdata().showTab || tabOf('guitar').some((e) => e.bar === bi || e.bar === bi + 1 || e.bar === bi - 1)) body += tabHtml('guitar', bi, GUITAR_NAMES);
  } else body += tabHtml('bass', bi, BASS_NAMES);
  return `<div class="gb-bar${cur ? ' is-now' : ''}" data-bar="${bi}">
    <div class="gb-barhead"><button type="button" class="gb-barnum" data-seek="${bar.s}" title="Ir a este compás">${bi + 1}</button>${sec ? `<span class="gb-barsec">${esc(sec.label)}</span>` : ''}</div>
    <div class="gb-lane"><div class="gb-chords">${chordRow}</div>${body}${cur ? '<i class="gb-head" data-ref="head"></i>' : ''}</div>
  </div>`;
}
function tabHtml(lane, bi, names) {
  const n = S.bpb * 4, ev = tabOf(lane).filter((e) => e.bar === bi);
  const rows = names.map((nm, s) => {
    let cells = '';
    // Lo que dura cada nota (l, en semicorcheas): una línea gruesa sobre la cuerda.
    const hold = new Set();
    for (const x of ev) if (x.s === s && x.l > 1) for (let k = x.p + 1; k < Math.min(n, x.p + x.l); k++) hold.add(k);
    for (let p = 0; p < n; p++) {
      const e = ev.find((x) => x.p === p && x.s === s);
      const ed = editCell && editCell.lane === lane && editCell.bar === bi && editCell.p === p && editCell.s === s;
      cells += `<button type="button" class="gb-cell${e ? ' has-f' : ''}${!e && hold.has(p) ? ' is-hold' : ''}${e && e.l > 1 ? ' is-long' : ''}${p % 4 === 0 ? ' is-beat' : ''}${ed ? ' is-edit' : ''}" data-lane="${lane}" data-bar="${bi}" data-p="${p}" data-s="${s}" title="${nm} · ${p / 4 + 1 | 0}.${(p % 4) + 1}">${e ? e.f : ''}</button>`;
    }
    return `<div class="gb-string"><b>${nm}</b><div class="gb-cells" style="--n:${n}">${cells}</div></div>`;
  }).join('');
  return `<div class="gb-tab gb-tab--${lane}">${rows}</div>`;
}
function diagramsHtml(bi) {
  const ch = S.chords[bi] || [], nx = [];
  for (let k = bi; k < Math.min(S.bars.length, bi + 6) && nx.length < 2; k++) for (const c of S.chords[k] || []) { if (!nx.length || nx[nx.length - 1] !== c.name) nx.push(c.name); if (nx.length >= 2) break; }
  const pos = S.audio ? beatPos(S.bars[bi], S.audio.currentTime || 0) : 0;
  let now = null; for (const c of ch) if (c.at <= pos + 0.01) now = c.name;
  now = now || nx[0];
  const next = nx.find((x) => x !== now) || '';
  const ci = capoInfo();
  const one = (name, cls) => { const nm = ci.capo ? shapeName(name, ci) : name; const svg = diagCache.get(nm); return `<div class="gb-diag ${cls}" data-chord="${esc(name)}"><b>${esc(nm)}</b><div class="gb-svg"${svg == null ? ` data-diag="${esc(nm)}"` : ''}>${svg || ''}</div>${ci.capo ? `<small>suena ${esc(name)}</small>` : ''}</div>`; };
  return (now ? one(now, 'is-now') : '') + (next ? one(next, 'is-next') : '');
}
// Diagramas ya dibujados (por nombre): al cambiar de compás aparecen al instante, sin hueco.
const diagCache = new Map();
let diagLib = null;
async function fillDiagrams() {
  const els = panel ? [...panel.querySelectorAll('.gb-svg[data-diag]')] : [];
  if (!els.length) return;
  if (!diagLib) { const D = await import('../ui/chordDiagram.js'); diagLib = { D, db: await D.loadDb() }; }
  const { D, db } = diagLib;
  for (const el of els) {
    const nm = el.dataset.diag;
    if (!diagCache.has(nm)) { const sh = D.guitarShape(nm, db); diagCache.set(nm, sh ? D.guitarSvg(sh) : '<span class="gb-nodiag">sin diagrama</span>'); }
    el.innerHTML = diagCache.get(nm); el.removeAttribute('data-diag');
  }
}
// Pone el HTML nuevo tocando solo lo que cambió (sin reconstruir el panel en cada compás:
// así no parpadea al cambiar de acorde).
function patchNode(a, b) {
  if (a.isEqualNode(b)) return;
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName || a.childNodes.length !== b.childNodes.length) { a.replaceWith(b); return; }
  if (a.nodeType === 3) { a.textContent = b.textContent; return; }
  if (a.nodeType !== 1) { a.replaceWith(b); return; }
  for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
  for (const at of [...b.attributes]) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  const bc = [...b.childNodes];
  [...a.childNodes].forEach((c, i) => patchNode(c, bc[i]));
}
function patchHtml(el, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const next = tpl.content;
  if (el.childNodes.length !== next.childNodes.length) { el.replaceChildren(...next.childNodes); return; }
  const nc = [...next.childNodes];
  [...el.childNodes].forEach((c, i) => patchNode(c, nc[i]));
}
function nextBarsHtml(bi) {
  let h = '';
  // El siguiente compás (bi+1) ya se ve al lado en pantallas anchas: ahí se oculta (CSS).
  for (let k = bi + 1; k < Math.min(S.bars.length, bi + 6); k++) {
    const names = [...new Set((S.chords[k] || []).map((c) => c.name))];
    const ci = capoInfo();
    h += `<button type="button" class="gb-nb${k === bi + 1 ? ' is-n1' : ''}" data-seek="${S.bars[k].s}"><small>${k + 1}</small>${names.map((x) => esc(ci.capo ? shapeName(x, ci) : x)).join(' · ') || '—'}</button>`;
  }
  return h;
}

function render(full) {
  if (!panel) return;
  const body = panel.querySelector('[data-ref="body"]');
  const head = panel.querySelector('[data-ref="info"]');
  if (!S || !S.bars || !S.bars.length) {
    head.innerHTML = S && S.song ? `<b>${esc(S.song.title)}</b>` : '';
    const empty = !(S && S.song);
    panel.classList.toggle('is-empty', empty);
    body.innerHTML = empty
      ? `<div class="gb-empty"><span class="gb-empty-ic">${GUITAR_ICON}</span><b>Carga una canción para empezar</b><p>${esc((S && S.status) || '')}</p></div>`
      : `<p class="gb-msg">${esc((S && S.status) || '')}</p>`;
    panel.querySelector('[data-ref="sec"]').hidden = true;
    return;
  }
  panel.classList.remove('is-empty');
  const t = S.audio.currentTime || 0;
  const bi = Math.max(0, barIndexAt(S.bars, t));
  const key = getEffectiveKey(S.song) || S.song.key || '';
  const ci = capoInfo();
  head.innerHTML = `<b>${esc(S.song.title)}</b><span class="gb-pill">Tono: ${esc(key || '—')}</span><span class="gb-pill">♩ = ${S.bpm} · ${S.bpb}/4</span>`;
  panel.querySelectorAll('[data-view]').forEach((b) => { const on = b.dataset.view === view; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
  const capoSel = panel.querySelector('[data-ref="capo"]');
  if (capoSel) { capoSel.value = gdata().capo == null ? 'auto' : String(gdata().capo); capoSel.closest('.gb-field').hidden = view !== 'guitar'; const o = capoSel.querySelector('option[value="auto"]'); if (o) o.textContent = `Auto (${ci.auto && ci.capo ? 'cejilla ' + ci.capo : 'sin cejilla'})`; }
  const patSel = panel.querySelector('[data-ref="pattern"]');
  if (patSel) { patSel.closest('.gb-pat').hidden = view !== 'guitar'; const g = gdata(); patSel.value = typeof g.pattern === 'string' && PATTERNS[g.pattern] ? g.pattern : Array.isArray(g.pattern) ? 'custom' : 'auto'; }
  const secOnly = panel.querySelector('[data-ref="secOnly"]');
  const { cur } = sectionAt(t);
  if (secOnly) { secOnly.closest('label').hidden = view !== 'guitar' || !cur; secOnly.checked = !!(cur && gdata().sections && gdata().sections[normSection(cur.label)]); const sp = panel.querySelector('[data-ref="secName"]'); if (sp) sp.textContent = cur ? cur.label.replace(/\s*\d+$/, '') : ''; }
  const tabTg = panel.querySelector('[data-ref="showTab"]');
  if (tabTg) { tabTg.closest('label').hidden = view !== 'guitar'; tabTg.checked = !!gdata().showTab; }

  let html = '';
  if (S.status) html += `<p class="gb-msg gb-msg--soft">${esc(S.status)}</p>`;
  if (view === 'bass') {
    const b = bassState();
    if (b.msg) html += `<div class="gb-bassmsg"><p>${b.msg}</p>${b.btn ? `<button type="button" class="gb-btn gb-btn--primary" data-act="${b.act}">${b.btn}</button>` : ''}${b.alt ? b.alt : ''}</div>`;
  }
  html += `<div class="gb-bars">${barHtml(bi, view, true)}${barHtml(bi + 1, view, false)}</div>`;
  if (view === 'guitar') html += `<div class="gb-lower"><div class="gb-diags">${diagramsHtml(bi)}</div><div class="gb-next"><span class="gb-next-t">Siguientes compases</span><div class="gb-nbs">${nextBarsHtml(bi)}</div></div></div>`;
  else if (bassTabReady()) html += `<div class="gb-lower gb-lower--bass"><span class="gb-hint">Clic en una casilla para escribir o corregir el traste · Supr la borra.</span><button type="button" class="gb-btn" data-act="bass-redo">Volver a sacar el bajo</button></div>`;
  patchHtml(body, html);
  lastBar = bi;
  fillDiagrams();
  paintSection(t);
  moveHead(t);
  if (editCell) { const el = body.querySelector('.gb-cell.is-edit'); if (el) el.focus(); }
}
function paintSection(t) {
  const el = panel.querySelector('[data-ref="sec"]');
  const { cur, next } = sectionAt(t);
  el.hidden = !cur && !next;
  if (el.hidden) return;
  const a = cur ? cur.t : 0, z = next ? next.t : (S.audio.duration || S.bars[S.bars.length - 1].e);
  el.querySelector('b').textContent = cur ? cur.label : 'Antes de empezar';
  el.querySelector('small').textContent = next ? `Sigue: ${next.label}` : '';
  el.querySelector('i').style.width = `${Math.max(0, Math.min(100, ((t - a) / Math.max(0.1, z - a)) * 100))}%`;
}
function moveHead(t) {
  const h = panel && panel.querySelector('[data-ref="head"]');
  if (!h || !S || !S.bars.length) return;
  const bi = Math.max(0, barIndexAt(S.bars, t)), pos = beatPos(S.bars[bi], t);
  h.style.left = `${(pos / S.bpb) * 100}%`;
  // Casilla del rasgueo que suena.
  const k = Math.floor(pos * 2);
  panel.querySelectorAll('.gb-bar.is-now .gb-slot').forEach((b, i) => b.classList.toggle('is-play', i === k));
}

// ── Bajo ────────────────────────────────────────────────────────────────
const bassStem = () => { const st = S && S.song && S.song.audio && Array.isArray(S.song.audio.stems) ? S.song.audio.stems : []; return st.find((x) => x && x.kind === 'bass' && x.url) || null; };
const bassTabReady = () => !!(gdata().bass && gdata().bass[S.type] && Array.isArray(gdata().bass[S.type].events));
function bassState() {
  if (bassJob) return { msg: esc(bassJob.msg || 'Trabajando…') + (bassJob.p != null ? ` <b>${Math.round(bassJob.p * 100)} %</b>` : '') };
  const stem = bassStem();
  if (stem && stem.from && stem.from !== S.type && !bassTabReady()) return { msg: `La pista de bajo se sacó del <b>${stem.from === 'original' ? 'original' : 'la secuencia'}</b>: carga esa pista para ver su línea de bajo en sus compases.` };
  if (!stem && !bassTabReady()) return { msg: 'Para la línea de bajo hace falta la <b>pista de bajo separada</b>. LivePads la saca de esta pista con IA (unos minutos, solo la primera vez) y la guarda con la canción.', btn: 'Separar el bajo', act: 'bass-sep' };
  if (!bassTabReady()) return { msg: 'Ya está la pista de bajo separada. LivePads escucha cada nota y la escribe en tablatura (sale bastante parecida a la grabación; puedes corregirla a mano).', btn: 'Sacar la línea de bajo', act: 'bass-tr' };
  return {};
}
async function readBuffer(url) {
  let arr;
  if (/^(livepads:|file:)/i.test(url) && window.electronAPI?.readAudioFile) arr = await window.electronAPI.readAudioFile(url);
  else arr = await (await fetch(url)).arrayBuffer();
  const ctx = new OfflineAudioContext(1, 22050, 22050);
  return ctx.decodeAudioData(arr);
}
async function separateBass() {
  if (bassJob || !S || !S.audio || !S.audio.buffer) return;
  if (!window.electronAPI?.stemsSeparate) { window.showToast?.('Esta versión no puede separar pistas.', 'error'); return; }
  const mine = S;
  bassJob = { msg: 'Separando el bajo con IA (unos minutos)…', p: 0 }; render(true);
  const off = window.electronAPI.onStemsSeparateProgress?.(({ fraction }) => { if (bassJob) { bassJob.p = fraction || 0; render(true); } });
  try {
    const buf = mine.audio.buffer;
    const ch0 = buf.getChannelData(0).slice(), ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1).slice() : ch0;
    const res = await window.electronAPI.stemsSeparate({ channels: [ch0, ch1], sampleRate: buf.sampleRate, mode: '4stem' });
    if (!res || res.cancelled || !Array.isArray(res.stems)) throw new Error('Se canceló la separación.');
    bassJob = { msg: 'Guardando las pistas separadas con la canción…' }; render(true);
    const { encodeMp3Async } = await import('../audio/mp3Pool.js');
    const { songSlug, attachStem } = await import('../stems/songStems.js');
    const NAMES = { vocals: 'Voz', drums: 'Batería', bass: 'Bajo', other: 'Otros' };
    for (const st of res.stems) {
      const chs = st.channels.map((c) => (c instanceof Float32Array ? c : new Float32Array(c)));
      const mp3 = await encodeMp3Async(chs[0], chs[1] || null, res.sampleRate, 160);
      const name = `${NAMES[st.kind] || st.kind} (separada)`;
      const url = await window.electronAPI.saveSongStem({ buffer: mp3, songSlug: songSlug(mine.song), name, ext: 'mp3' });
      attachStem(mine.song, { url, name, kind: st.kind });
      const st2 = mine.song.audio.stems.find((x) => x.url === url); if (st2) st2.from = mine.type;
    }
    const lib = libSongFor(mine.song); if (lib && lib !== mine.song) lib.audio = mine.song.audio;
    try { window.electronAPI?.saveGiSetlist?.(getSongs()); } catch (_) {}
    window.dispatchEvent(new CustomEvent('livepads:songs-changed', { detail: { songId: mine.song.id, stems: true } }));
    bassJob = null;
    if (S === mine) await transcribeBass();
  } catch (e) {
    bassJob = null; render(true);
    window.showToast?.('No se pudo separar el bajo: ' + ((e && e.message) || e), 'error');
  } finally { try { off && off(); } catch (_) {} }
}
async function transcribeBass() {
  const stem = bassStem();
  if (bassJob || !stem || !S || !S.bars.length) return;
  const mine = S;
  bassJob = { msg: 'Escuchando la pista de bajo…', p: 0 }; render(true);
  try {
    const buf = await readBuffer(stem.url);
    const mono = new Float32Array(buf.length);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) mono[i] += d[i] / buf.numberOfChannels; }
    const notes = await new Promise((resolve, reject) => {
      const w = new Worker(new URL('./bassWorker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => { const m = e.data; if (m.type === 'progress') { if (bassJob) { bassJob.p = m.p; render(true); } } else if (m.type === 'done') { w.terminate(); resolve(m.notes); } else if (m.type === 'error') { w.terminate(); reject(new Error(m.error)); } };
      w.onerror = (e) => { w.terminate(); reject(new Error(e.message || 'Error al escuchar el bajo')); };
      w.postMessage({ mono, sr: buf.sampleRate }, [mono.buffer]);
    });
    if (S !== mine) return;
    const events = bassToTab(notes, mine.bars);
    const g = gdata(); g.bass = g.bass || {};
    g.bass[mine.type] = { src: stem.url, events, at: Date.now() };
    save();
    bassJob = null; render(true);
    window.showToast?.(`✓ Línea de bajo lista: ${events.length} notas. Corrige a mano lo que no cuadre.`, 'success');
  } catch (e) {
    bassJob = null; render(true);
    window.showToast?.('No se pudo sacar la línea de bajo: ' + ((e && e.message) || e), 'error');
  }
}

// ── Interacción ─────────────────────────────────────────────────────────
function seek(t) { if (S && S.audio && Number.isFinite(t)) { try { S.audio.currentTime = Math.max(0, t); } catch (_) {} render(true); } }
function onClick(e) {
  if (e.target.closest('[data-act="close"]')) { closeGuitarTool(); return; }
  const v = e.target.closest('[data-view]');
  if (v) { view = v.dataset.view; sv(TAB_KEY, view); editCell = null; render(true); return; }
  if (!S || !S.bars || !S.bars.length) return;
  const sk = e.target.closest('[data-seek]');
  if (sk) { seek(parseFloat(sk.dataset.seek)); return; }
  const slot = e.target.closest('.gb-slot');
  if (slot) { cycleSlot(+slot.dataset.bar, +slot.dataset.slot); return; }
  const cell = e.target.closest('.gb-cell');
  if (cell) { editCell = { lane: cell.dataset.lane, bar: +cell.dataset.bar, p: +cell.dataset.p, s: +cell.dataset.s, typed: '' }; render(true); return; }
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'bass-sep') separateBass();
  else if (act === 'bass-tr') transcribeBass();
  else if (act === 'bass-redo') {
    const b = gdata().bass && gdata().bass[S.type];
    const go = () => { delete gdata().bass[S.type]; save(); transcribeBass(); };
    if (b && b.edited) import('../ui/dialog.js').then((m) => m.confirmDialogAsync({ title: 'Volver a sacar el bajo', message: 'Se pierden las correcciones que hiciste a mano en esta línea de bajo.', confirmLabel: 'Volver a sacar' })).then((ok) => { if (ok) go(); }).catch(() => go());
    else go();
  }
}
function cycleSlot(bi, k) {
  const bar = S.bars[bi]; if (!bar) return;
  const { cur } = sectionAt(bar.s + 0.05);
  const g = gdata();
  const slots = patternFor(g, cur && cur.label, S.bpb).slice();
  slots[k] = nextSlot(slots[k]);
  const secOnly = panel.querySelector('[data-ref="secOnly"]');
  if (cur && secOnly && secOnly.checked) { g.sections = g.sections || {}; g.sections[normSection(cur.label)] = slots; }
  else g.pattern = slots;
  save(); render(true);
}
function onChange(e) {
  if (!S) return;
  const g = gdata();
  if (e.target.matches('[data-ref="capo"]')) { g.capo = e.target.value === 'auto' ? 'auto' : Number(e.target.value); save(); render(true); }
  else if (e.target.matches('[data-ref="pattern"]')) {
    const v = e.target.value;
    if (v === 'auto') delete g.pattern; else if (PATTERNS[v]) g.pattern = v;
    save(); render(true);
  } else if (e.target.matches('[data-ref="secOnly"]')) {
    const { cur } = sectionAt(S.audio.currentTime || 0);
    if (!cur) return;
    g.sections = g.sections || {};
    const k = normSection(cur.label);
    if (e.target.checked) g.sections[k] = patternFor(g, '', S.bpb); else delete g.sections[k];
    save(); render(true);
  } else if (e.target.matches('[data-ref="showTab"]')) { g.showTab = e.target.checked; save(); render(true); }
}
function onKey(e) {
  if (!editCell || !panel || panel.closest('[hidden]')) return;
  const lane = editCell.lane;
  const put = (f) => { setTab(lane, setTabCell(tabOf(lane), editCell.bar, editCell.p, editCell.s, f)); };
  if (/^[0-9]$/.test(e.key)) {
    e.preventDefault(); e.stopPropagation();
    editCell.typed = (editCell.typed + e.key).slice(-2);
    if (+editCell.typed > 24) editCell.typed = e.key;
    put(+editCell.typed); render(true); return;
  }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); put(null); editCell.typed = ''; render(true); return; }
  const mv = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (mv) {
    e.preventDefault(); e.stopPropagation();
    const n = S.bpb * 4, strings = lane === 'bass' ? BASS_NAMES.length : GUITAR_NAMES.length;
    let { bar, p, s } = editCell;
    p += mv[0]; s = Math.max(0, Math.min(strings - 1, s + mv[1]));
    if (p >= n) { p = 0; bar = Math.min(S.bars.length - 1, bar + 1); } else if (p < 0) { p = n - 1; bar = Math.max(0, bar - 1); }
    editCell = { lane, bar, p, s, typed: '' };
    if (bar !== Math.max(0, barIndexAt(S.bars, S.audio.currentTime || 0)) && bar !== Math.max(0, barIndexAt(S.bars, S.audio.currentTime || 0)) + 1 && S.audio.paused) seek(S.bars[bar].s + 0.01);
    else render(true);
    return;
  }
  if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); editCell = null; render(true); }
}

function loop() {
  raf = 0;
  if (!ov || ov.hidden) return;
  raf = requestAnimationFrame(loop);
  if (!S || !S.audio || !S.bars || !S.bars.length) return;
  const t = S.audio.currentTime || 0;
  const bi = Math.max(0, barIndexAt(S.bars, t));
  if (bi !== lastBar) { if (editCell && !S.audio.paused) editCell = null; render(true); return; }
  moveHead(t);
  paintSection(t);
}

// ── Panel ───────────────────────────────────────────────────────────────
function build() {
  ov = document.createElement('div');
  ov.id = 'guitar-overlay'; ov.hidden = true;
  ov.innerHTML = `<div class="gb-panel" role="dialog" aria-label="Guitarra y bajo">
    <div class="gb-top" data-ref="drag">
      <span class="gb-ic" aria-hidden="true">${GUITAR_ICON}</span>
      <span class="gb-titles"><h3>Guitarra y bajo</h3><small>Acordes, rasgueo y bajo de la canción que suena</small></span>
      <div class="gb-info" data-ref="info"></div>
      <div class="ui-seg gb-views" role="group" aria-label="Instrumento"><button type="button" class="ui-seg-btn" data-view="guitar">Guitarra</button><button type="button" class="ui-seg-btn" data-view="bass">Bajo</button></div>
      <button type="button" class="gb-x" data-act="close" aria-label="Cerrar" title="Cerrar (Esc)">✕</button>
    </div>
    <div class="gb-sec" data-ref="sec" hidden><b></b><div class="gb-secbar"><i></i></div><small></small></div>
    <div class="gb-tools">
      <label class="gb-field"><span>Cejilla</span><select data-ref="capo"><option value="auto">Auto</option>${Array.from({ length: 8 }, (_, i) => `<option value="${i}">${i ? 'Traste ' + i : 'Sin cejilla'}</option>`).join('')}</select></label>
      <div class="gb-pat"><label class="gb-field"><span>Rasgueo</span><select data-ref="pattern"><option value="auto">Según el compás</option>${Object.entries(PATTERNS).map(([k, p]) => `<option value="${k}">${esc(p.label)}</option>`).join('')}<option value="custom" disabled>Personalizado (clic en las flechas)</option></select></label>
      <label class="gb-check" title="El rasgueo que cambies se guarda solo para este tipo de sección (todos los coros, todos los versos…)"><input type="checkbox" class="gb-switch" data-ref="secOnly"> Solo en <b data-ref="secName"></b></label></div>
      <label class="gb-check" title="Una tablatura de 6 cuerdas bajo el rasgueo, para escribir riffs y punteos"><input type="checkbox" class="gb-switch" data-ref="showTab"> Tablatura</label>
    </div>
    <div class="gb-body" data-ref="body"></div>
  </div>`;
  document.body.appendChild(ov);
  panel = ov.querySelector('.gb-panel');
  ov.addEventListener('click', onClick);
  ov.addEventListener('change', onChange);
  document.addEventListener('keydown', onKey, true);
  drag(panel, panel.querySelector('[data-ref="drag"]'));
  const p = ld(POS_KEY, null);
  if (p && Number.isFinite(p.x)) { panel.style.left = Math.max(0, Math.min(innerWidth - 200, p.x)) + 'px'; panel.style.top = Math.max(0, Math.min(innerHeight - 80, p.y)) + 'px'; panel.style.transform = 'none'; }
}
function drag(pn, handle) {
  let on = false, sx = 0, sy = 0, ox = 0, oy = 0;
  handle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, select, input, label')) return;
    const r = pn.getBoundingClientRect(); on = true; sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
    pn.style.transform = 'none'; pn.style.left = ox + 'px'; pn.style.top = oy + 'px'; handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener('pointermove', (e) => {
    if (!on) return;
    pn.style.left = Math.max(8 - pn.offsetWidth + 120, Math.min(innerWidth - 120, ox + e.clientX - sx)) + 'px';
    pn.style.top = Math.max(8, Math.min(innerHeight - 60, oy + e.clientY - sy)) + 'px';
  });
  const end = () => { if (!on) return; on = false; const r = pn.getBoundingClientRect(); sv(POS_KEY, { x: Math.round(r.left), y: Math.round(r.top) }); };
  handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
}

export function openGuitarTool() {
  if (!ov) build();
  if (!ov.hidden) { closeGuitarTool(); return; }
  ov.hidden = false;
  requestAnimationFrame(() => ov.classList.add('open'));
  document.getElementById('btn-guitar')?.setAttribute('aria-pressed', 'true');
  popModal = pushModal(() => { if (editCell) { editCell = null; render(true); return; } closeGuitarTool(); });
  const s = getCurrentSong(), a = getTrackAudio();
  if (!S || S.song !== s || S.audio !== a || S.type !== getCurrentType()) prepare(); else render(true);
  if (!raf) raf = requestAnimationFrame(loop);
}
export function closeGuitarTool() {
  if (!ov || ov.hidden) return;
  ov.classList.remove('open'); ov.hidden = true; editCell = null;
  document.getElementById('btn-guitar')?.setAttribute('aria-pressed', 'false');
  if (popModal) { try { popModal(); } catch (_) {} popModal = null; }
}
export const isGuitarToolOpen = () => !!(ov && !ov.hidden);

export function initGuitarTool() {
  document.getElementById('btn-guitar')?.addEventListener('click', () => openGuitarTool());
  // Otra canción u otra pista: se vuelve a preparar si el panel está abierto.
  window.addEventListener('livepads:track-loaded', () => { if (isGuitarToolOpen()) setTimeout(prepare, 200); else S = null; });
  window.addEventListener('livepads:track-cleared', () => { if (isGuitarToolOpen()) prepare(); else S = null; });
  // Secciones o letra cambiadas: acordes y secciones al día.
  window.addEventListener('livepads:songs-changed', (e) => { if (isGuitarToolOpen() && S && S.song && !(e.detail && e.detail.stems)) { S.secs = (markersFor(S.song, S.type) || []).filter((m) => m && Number.isFinite(m.t)).sort((a, b) => a.t - b.t); prepareChords(); } });
  window.addEventListener('livepads:chords-ready', () => { if (isGuitarToolOpen()) prepareChords(); });
}
async function prepareChords() {
  if (!S || !S.bars || !S.bars.length) return;
  const mine = S;
  try { const L = await import('../ui/chordLane.js'); const r = await L.laneSegments(); if (S === mine && r) { mine.chords = chordsInBars(mine.bars, r.segs); render(true); } } catch (_) {}
}

// Para las pruebas.
export function _gtDebug() { return S ? { status: S.status, bars: S.bars ? S.bars.length : 0, bpb: S.bpb, bpm: S.bpm, chords: (S.chords || []).slice(0, 8).map((c) => c.map((x) => x.name + '@' + x.at).join(' ')), view, bass: gdata().bass ? Object.fromEntries(Object.entries(gdata().bass).map(([k, v]) => [k, v && v.events ? v.events.length : 0])) : null, tab: gdata().tab || null, pattern: gdata().pattern || null, sections: gdata().sections || null, capo: gdata().capo ?? null, job: bassJob && bassJob.msg } : null; }
export function _gtSetView(v) { view = v; render(true); }
