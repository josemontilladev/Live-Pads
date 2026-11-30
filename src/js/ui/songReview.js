// «Canciones por revisar»: lo que le falta o tiene dudoso a cada canción de la
// librería, con el botón que lo arregla al lado. Las tareas largas (sincronizar la
// letra, analizar) van de una en una en segundo plano y la lista se actualiza sola.

import { getSongs } from '../state/store.js';
import { reviewLibrary, reviewSong, mainSlot } from '../data/songReview.js';
import { pushModal } from './modalStack.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LABEL = { sync: 'Sincronizar', review: 'Revisar', analyze: 'Analizar', detect: 'Detectar', transpose: 'Pasar la letra' };
const FILTERS = [
  ['all', 'Todo'],
  ['lyrics', 'Letra', ['nosync', 'oldsync', 'check', 'lyrics', 'chords']],
  ['sections', 'Secciones', ['nosections']],
  ['key', 'Tono y BPM', ['keybpm', 'cifrakey']],
];

const save = () => { try { window.electronAPI?.saveGiSetlist?.(getSongs()); } catch (_) {} window.dispatchEvent(new CustomEvent('livepads:songs-changed')); };

// Cola: una tarea larga a la vez (no se pisan dos análisis de IA).
const queue = [];
let busy = null;   // { songId, act }
const listeners = new Set();
const notify = () => listeners.forEach((fn) => { try { fn(); } catch (_) {} });
async function pump() {
  if (busy || !queue.length) return;
  const job = queue.shift();
  busy = job; notify();
  try { await job.run(); } catch (err) { window.showToast?.(`«${job.title}»: ${err?.message || err}`, 'error'); }
  busy = null; save(); notify();
  pump();
}
function enqueue(song, act, run) {
  if ((busy && busy.songId === song.id && busy.act === act) || queue.some((j) => j.songId === song.id && j.act === act)) return;
  queue.push({ songId: song.id, act, title: song.title, run });
  notify(); pump();
}
const state = (song, act) => (busy && busy.songId === song.id && busy.act === act ? 'run' : queue.some((j) => j.songId === song.id && j.act === act) ? 'wait' : null);

async function act(song, issue, repaint) {
  const slot = mainSlot(song);
  if (issue.act === 'review') {
    const { openLyricSync } = await import('../live/lyricSyncEditor.js');
    openLyricSync(song, { type: slot });
    return;
  }
  if (issue.act === 'transpose') {
    const { transposeAll, keyPrefersFlats } = await import('./chordTransposer.js');
    song.lyrics = transposeAll(song.lyrics, issue.shift, keyPrefersFlats(song.key));
    save(); repaint();
    window.showToast?.(`✓ Letra de «${song.title}» pasada de ${issue.from} a ${song.key}.`, 'success');
    return;
  }
  if (issue.act === 'detect') {
    enqueue(song, 'detect', async () => {
      const { completarBpmTono } = await import('./newSongModal.js');
      await completarBpmTono(song, save);
    });
    return;
  }
  if (issue.act === 'sync') {
    enqueue(song, 'sync', async () => {
      const { startAiSync } = await import('../live/lyricSyncEditor.js');
      const job = startAiSync(song, slot, undefined, { quiet: true });
      await job.promise;
      if (job.error) throw new Error(job.error);
    });
    return;
  }
  if (issue.act === 'analyze') {
    enqueue(song, 'analyze', async () => {
      const { analyzeJob } = await import('./libraryAnalyze.js');
      await analyzeJob({ song, slot }, () => {}, { sync: false });
    });
  }
}

export function openSongReview() {
  if (document.getElementById('srv-box')) return;
  const ov = document.createElement('div');
  ov.className = 'vn-overlay';
  ov.innerHTML = `<div class="vn-box srv-box" id="srv-box" role="dialog" aria-modal="true" aria-label="Canciones por revisar">
    <div class="vn-head"><b>Canciones por revisar</b><span>Lo que le falta o quedó dudoso a cada canción, con el botón que lo arregla. Las tareas largas van de una en una en segundo plano: puedes cerrar esta ventana.</span></div>
    <div class="srv-filters" data-ref="filters"></div>
    <div class="srv-list" data-ref="list"></div>
    <div class="vn-actions"><button type="button" class="vn-btn" data-act="close">Cerrar</button></div>
  </div>`;
  document.body.appendChild(ov);
  const $ = (s) => ov.querySelector(s);
  let filter = 'all';
  const close = () => { listeners.delete(paint); pop(); ov.remove(); };
  const pop = pushModal(close, ov);

  function paint() {
    if (!ov.isConnected) { listeners.delete(paint); return; }
    const all = reviewLibrary(getSongs());
    const f = FILTERS.find((x) => x[0] === filter);
    const rows = all.map((r) => ({ ...r, issues: f && f[2] ? r.issues.filter((i) => f[2].includes(i.id)) : r.issues })).filter((r) => r.issues.length);
    $('[data-ref="filters"]').innerHTML = FILTERS.map(([id, label, ids]) => {
      const n = ids ? all.filter((r) => r.issues.some((i) => ids.includes(i.id))).length : all.length;
      return `<button type="button" class="srv-chip${filter === id ? ' is-on' : ''}" data-filter="${id}">${esc(label)} <i>${n}</i></button>`;
    }).join('') + ((filter === 'lyrics' || filter === 'sections') && rows.length > 3 ? `<button type="button" class="srv-chip srv-bulk" data-bulk="1">Hacerlo con todas…</button>` : '') + (queue.length || busy ? `<span class="srv-queue">${busy ? `Trabajando en «${esc(busy.title)}»` : ''}${queue.length ? ` · ${queue.length} en cola` : ''}</span>` : '');
    $('[data-ref="list"]').innerHTML = rows.length ? rows.slice(0, 200).map(({ song, issues }) => `
      <div class="srv-row" data-id="${esc(song.id)}">
        <div class="srv-title"><b>${esc(song.title)}</b><small>${esc(song.artist || '')}</small></div>
        <ul class="srv-issues">${issues.map((i, k) => {
          const st = i.act ? state(song, i.act === 'detect' ? 'detect' : i.act) : null;
          const btn = i.act ? `<button type="button" class="srv-act" data-k="${k}" ${st ? 'disabled' : ''}>${st === 'run' ? 'Trabajando…' : st === 'wait' ? 'En cola' : (i.act === 'transpose' ? `${LABEL.transpose} a ${esc(song.key)}` : LABEL[i.act])}</button>` : '';
          return `<li><span>${esc(i.text)}</span>${btn}</li>`;
        }).join('')}</ul>
      </div>`).join('') : '<p class="red-none">Todo en orden por aquí. 🎉</p>';
    ov._rows = rows;
  }
  ov.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="close"]') || e.target === ov) { close(); return; }
    if (e.target.closest('[data-bulk]')) {
      // Muchas: mejor la cola de toda la librería (con la letra sincronizada), que se puede parar y seguir otro día.
      close();
      try { localStorage.setItem('livepads.libAnalyze.sync', '1'); } catch (_) {}
      import('./libraryAnalyze.js').then((m) => m.openLibraryAnalyze());
      return;
    }
    const chip = e.target.closest('[data-filter]');
    if (chip) { filter = chip.dataset.filter; paint(); return; }
    const b = e.target.closest('.srv-act');
    if (!b) return;
    const row = b.closest('.srv-row');
    const r = (ov._rows || []).find((x) => x.song.id === row.dataset.id);
    const issue = r && r.issues[Number(b.dataset.k)];
    if (r && issue) act(r.song, issue, paint).then(paint);
  });
  listeners.add(paint);
  paint();
}

export { reviewSong };
