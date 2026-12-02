// ─────────────────────────────────────────────────────────────────────────
// Selector de repertorio en la cabecera de la pestaña Librería.
//   · Lista "Todas las canciones" + las librerías de la nube + "+ Crear librería…".
//   · Arranca en la librería ACTIVA de la configuración del usuario.
//   · Al cambiar, filtra la lista y fija esa librería como activa.
// Solo aparece con la nube activada y sesión iniciada; en modo local se oculta
// y la lista muestra todo (comportamiento de siempre).
// ─────────────────────────────────────────────────────────────────────────

import { q } from '../utils/dom.js';
import { isCloudEnabled, isLoggedIn, onAuthChange } from './supabase.js';
import { listLibraries, getCachedLibraries, getActiveLibraryId, setActiveLibraryId, createLibrary } from './libraries.js';
import { setLibraryScope, renderGiList } from '../ui/giList.js';

let wired = false;
let activeScope = 'all';   // última opción válida (para revertir si se elige "Crear")

function repaint() {
  renderGiList(q('#gi-search')?.value || '');
}

// Crea una librería nueva con un formulario INLINE dentro del contenedor de la
// Librería (no un modal centrado). La deja activa al crearla.
function promptCreateLibrary() {
  const container = q('#gi-songs-container');
  if (!container) return;
  container.innerHTML = `
    <div class="gi-create-lib">
      <h4>Nueva librería</h4>
      <input type="text" class="gi-create-lib-name" placeholder="Nombre de la librería…" spellcheck="false">
      <div class="gi-create-lib-actions">
        <button class="nsl-btn" data-act="cancel">Cancelar</button>
        <button class="nsl-btn nsl-btn--primary" data-act="create">Crear</button>
      </div>
    </div>`;
  const input = container.querySelector('.gi-create-lib-name');
  setTimeout(() => input?.focus(), 50);
  const restore = () => {
    const sel = q('#gi-lib-select');
    if (sel) sel.value = activeScope;
    repaint();
  };
  const create = async () => {
    const n = (input.value || '').trim();
    if (!n) { input.focus(); return; }
    try {
      const lib = await createLibrary(n);
      if (lib && lib.id) setActiveLibraryId(lib.id);
      window.dispatchEvent(new CustomEvent('livepads:libraries-changed'));
      window.showToast?.(`Librería "${n}" creada.`, 'success');
    } catch (e) {
      window.showToast?.('No se pudo crear la librería: ' + (e.message || e), 'error');
      restore();
    }
  };
  container.querySelector('[data-act="cancel"]').onclick = restore;
  container.querySelector('[data-act="create"]').onclick = create;
  input.onkeydown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); create(); }
    else if (e.key === 'Escape') { e.preventDefault(); restore(); }
  };
}

export async function refreshLibrarySelector() {
  const row = q('#gi-lib-row');
  const sel = q('#gi-lib-select');
  if (!row || !sel) return;

  // Sin nube o sin sesión → ocultar y mostrar todo.
  if (!isCloudEnabled() || !isLoggedIn()) {
    row.classList.add('hidden');
    setLibraryScope('all');
    return;
  }

  // Online: lista fresca de Supabase (se cachea en disco). Offline / sin red:
  // caemos a la última lista cacheada para que el desplegable SIGA disponible
  // (antes desaparecía al fallar el fetch, aunque las canciones sí cargaban).
  let libs = [];
  try {
    libs = (await listLibraries()) || [];
  } catch (_) {
    libs = getCachedLibraries() || [];
  }
  // Por si el fetch devolvió vacío por un hipo de red pero hay caché previa.
  if (!libs.length) {
    const cached = getCachedLibraries();
    if (cached && cached.length) libs = cached;
  }
  if (!libs.length) { row.classList.add('hidden'); setLibraryScope('all'); return; }

  const active = getActiveLibraryId();
  const prev = sel.value;
  sel.innerHTML = '';
  sel.add(new Option('Todas las canciones', 'all'));
  libs.forEach((l) => sel.add(new Option(l.name, l.id)));
  // "Solo locales" se quitó a propósito. La última opción es la acción de crear.
  sel.add(new Option('+ Crear librería…', '__create'));

  // Selección inicial: conserva la previa si sigue siendo válida; si no, la
  // librería activa; si no, "Todas".
  const valid = (v) => v === 'all' || libs.some((l) => l.id === v);
  const initial = valid(prev) ? prev : (active && libs.some((l) => l.id === active) ? active : 'all');
  sel.value = initial;
  activeScope = initial;
  setLibraryScope(initial);
  row.classList.remove('hidden');
  syncPicker();

  if (!wired) {
    wired = true;
    sel.addEventListener('change', () => {
      const v = sel.value;
      // "Crear librería…" no es un ámbito: revierte la selección y abre el diálogo.
      if (v === '__create') { sel.value = activeScope; promptCreateLibrary(); return; }
      activeScope = v;
      setLibraryScope(v);
      if (v !== 'all') setActiveLibraryId(v);
      repaint();
    });
  }
  repaint();
}

// ── Selector visual (botón + menú propio) sobre el <select> nativo ──────────
// El <select> sigue siendo la fuente de verdad (lo lee también el Servicio); este
// botón lo muestra con el nombre completo y un menú con el estilo de la app.
const ICO_CHECK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
const escH = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function syncPicker() {
  const sel = q('#gi-lib-select'), name = q('#gi-lib-pick-name');
  if (!sel || !name) return;
  const o = sel.options[sel.selectedIndex];
  const txt = o ? o.textContent : 'Todas las canciones';
  if (name.textContent !== txt) { name.textContent = txt; q('#gi-lib-pick')?.setAttribute('title', 'Repertorio: ' + txt); }
}
function closePicker() {
  const m = q('#gi-lib-menu'); if (m) m.hidden = true;
  q('#gi-lib-pick')?.setAttribute('aria-expanded', 'false');
}
function openPicker() {
  const sel = q('#gi-lib-select'), m = q('#gi-lib-menu');
  if (!sel || !m) return;
  const opts = [...sel.options];
  m.innerHTML = opts.map((o) => {
    if (o.value === '__create') return '<div class="gi-lib-menu-sep"></div><button type="button" class="gi-lib-menu-item is-action" data-v="__create" role="option">+ Crear librería…</button>';
    const on = o.value === sel.value;
    return `<button type="button" class="gi-lib-menu-item${on ? ' is-on' : ''}" data-v="${escH(o.value)}" role="option" aria-selected="${on}"><span>${escH(o.textContent)}</span>${on ? ICO_CHECK : ''}</button>`;
  }).join('');
  m.hidden = false;
  q('#gi-lib-pick')?.setAttribute('aria-expanded', 'true');
  m.querySelector('.is-on')?.focus();
}
function wirePicker() {
  const btn = q('#gi-lib-pick'), m = q('#gi-lib-menu'), sel = q('#gi-lib-select');
  if (!btn || !m || !sel || btn.dataset.wired) return;
  btn.dataset.wired = '1';
  btn.addEventListener('click', (e) => { e.stopPropagation(); if (m.hidden) openPicker(); else closePicker(); });
  m.addEventListener('click', (e) => {
    const it = e.target.closest('[data-v]'); if (!it) return;
    closePicker();
    if (sel.value !== it.dataset.v || it.dataset.v === '__create') { sel.value = it.dataset.v; sel.dispatchEvent(new Event('change')); }
    syncPicker();
  });
  m.addEventListener('keydown', (e) => {
    const items = [...m.querySelectorAll('[data-v]')]; const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[Math.min(items.length - 1, i + 1)]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[Math.max(0, i - 1)]?.focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); closePicker(); btn.focus(); }
  });
  document.addEventListener('click', (e) => { if (!m.hidden && !e.target.closest('#gi-lib-row')) closePicker(); });
  sel.addEventListener('change', syncPicker);
  // El <select> también cambia por código (al refrescar, al crear librería…).
  new MutationObserver(syncPicker).observe(sel, { childList: true, subtree: true });
  setInterval(syncPicker, 1000);
}

export function initLibrarySelector() {
  wirePicker();
  refreshLibrarySelector();
  window.addEventListener('livepads:libraries-changed', refreshLibrarySelector);
  window.addEventListener('livepads:library-synced', refreshLibrarySelector);
  onAuthChange(() => refreshLibrarySelector());
}
