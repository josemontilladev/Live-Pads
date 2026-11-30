// Modal popup para crear una canción nueva. Mismo look y comportamiento en
// Pads y en Stems (antes Pads abría el form inline en el sidebar y se "perdía").
// Llama onSaved(newSong) cuando el usuario guarda con un título válido.
//
//   openNewSongModal({ onSaved, defaults })
//     defaults?: { genre?, favorite?, libraryId? } — preconfigura la canción.
//
// Dar de alta una canción era un viaje de tres paradas: crear aquí, abrir el
// editor de letra para pegarla, y volver a entrar para el audio. Ahora la letra
// se pega en este mismo modal, y con el enlace de la cifra se rellena todo solo.

import { songEditFormHTML, applyLibrarySelection } from './songEditForm.js';
import { pushModal } from './modalStack.js';
import { cleanPastedLyrics, repairLyrics } from './lyricsFormat.js';
import { parseChordPage } from '../data/chordImporter.js';
import { parseSongFile } from '../data/songFileImport.js';
import { confirmDialogAsync } from './dialog.js';
import { getSongs } from '../state/store.js';
import { requireRoom } from '../billing/license.js';
import { cleanSingerKeys } from '../utils/singerKeys.js';
import { downloadYoutubeInto } from './audioLoadMenu.js';

// Fuentes soportadas por el importador (la lista blanca real vive en main.js,
// que es quien hace la petición; esto es solo el texto de ayuda).
const FUENTES = 'cifraclub.com · lacuerda.net';

// BPM y tono escuchando la pista original (solo los campos vacíos).
export async function completarBpmTono(song, persist) {
  if (String(song.bpm || '').trim() && String(song.key || '').trim()) return;
  const url = song.audio && song.audio.original;
  if (!url || !window.electronAPI?.readAudioFile) return;
  try {
    const { decodeAudio, detectBpm, detectKey } = await import('../audio/quickDetect.js');
    const buf = await decodeAudio(await window.electronAPI.readAudioFile(url));
    const hechos = [];
    if (!String(song.bpm || '').trim()) { const b = await detectBpm(buf); if (b) { song.bpm = String(Math.round(b)); hechos.push(`${song.bpm} BPM`); } }
    if (!String(song.key || '').trim()) { const k = await detectKey(buf); if (k) { song.key = k; hechos.push(`tono ${k}`); } }
    if (!hechos.length) return;
    persist();
    window.showToast?.(`«${song.title}»: ${hechos.join(' y ')} detectados de la pista original. Revísalos si hace falta.`, 'success');
  } catch (err) { console.warn('[nueva canción] BPM/tono:', err); }
}

// ¿La cifra está en otro tono que la grabación? (la web la da en el tono original y la
// pista suena, por ejemplo, un tono más arriba). Se ofrece pasarla con un clic. No se
// avisa si la diferencia es de una cuarta/quinta: ahí el tono de la cifra es ambiguo.
export async function revisarTonoCifra(song, persist) {
  try {
    const { keyOfLyrics, keyShift } = await import('../utils/chordKey.js');
    const cifra = keyOfLyrics(song.lyrics || '');
    if (!cifra || !song.audio || !song.audio.original || !window.electronAPI?.readAudioFile) return null;
    const { decodeAudio, detectKey } = await import('../audio/quickDetect.js');
    const audio = await detectKey(await decodeAudio(await window.electronAPI.readAudioFile(song.audio.original)));
    const d = audio ? keyShift(cifra.name, audio) : null;
    if (!d || Math.abs(d) === 5) return { cifra: cifra.name, audio, shift: 0 };
    // El tono de destino en el mismo modo que la cifra (si la cifra es C y la grabación
    // suena en Bm, la letra pasa a D, su relativo mayor).
    const { transposeKey } = await import('../utils/musicKeys.js');
    const target = transposeKey(cifra.name, d);
    let applied = false;
    window.showToast?.(`La cifra de «${song.title}» está en ${cifra.name} y la grabación suena en ${target}.`, 'warning', {
      ttl: 30000,
      action: {
        label: `Pasar la letra a ${target}`,
        onClick: async () => {
          if (applied) return;
          applied = true;
          const { transposeAll, keyPrefersFlats } = await import('./chordTransposer.js');
          song.lyrics = transposeAll(song.lyrics, d, keyPrefersFlats(target));
          song.key = target;
          persist();
          window.showToast?.(`✓ Letra de «${song.title}» pasada a ${target} (${d > 0 ? '+' : ''}${d} semitonos).`, 'success');
        },
      },
    });
    return { cifra: cifra.name, audio, target, shift: d };
  } catch (err) { console.warn('[nueva canción] tono de la cifra:', err); return null; }
}

// Con la pista original ya en casa, la canción se deja lista sola: pulsos y compases,
// acordes, volumen, letra sincronizada (si tiene letra) y secciones. Es lo mismo que
// «Analizar toda la librería», solo para esta canción. Si está sonando música en
// directo, espera para no quitarle procesador.
export async function analizarCancionNueva(song, persist) {
  if (!song.audio || !song.audio.original) return;
  await revisarTonoCifra(song, persist);
  try {
    const { isSounding } = await import('../state/performing.js');
    for (let i = 0; i < 360 && isSounding(); i++) await new Promise((r) => setTimeout(r, 5000));
    window.showToast?.(`Preparando «${song.title}»: acordes, secciones y letra sincronizada en segundo plano…`, 'info');
    const { analyzeJob } = await import('./libraryAnalyze.js');
    const { sections } = await analyzeJob({ song, slot: 'original' }, () => {}, { sync: true });
    persist();
    window.showToast?.(`✓ «${song.title}» lista: acordes${sections ? `, ${sections} secciones` : ''} y letra${song.lyricSync && song.lyricSync.original ? ' sincronizada' : ''}. Revísala cuando quieras.`, 'success', { ttl: 10000 });
  } catch (err) {
    console.warn('[nueva canción] análisis:', err);
  }
}

export function openNewSongModal({ onSaved, defaults = {} } = {}) {
  if (!requireRoom('songs', getSongs().length)) return;
  const newSong = {
    id: 'song_' + Date.now(),
    addedAt: Date.now(),
    title: 'Nueva Canción',
    artist: '', bpm: '', key: '',
    genre: defaults.genre || 'adoracion',
    tags: [],
    audio: { sequence: null, original: null },
  };
  if (defaults.favorite) newSong.favorite = true;
  if (defaults.libraryId) newSong.libraryId = defaults.libraryId;

  const headerHTML = `
    <div class="newsong-head">
      <span class="newsong-head-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
      </span>
      <span class="newsong-head-text">
        <h3 class="newsong-head-title">Nueva canción</h3>
        <span class="newsong-head-sub">Tono, BPM y compás se aplican al lanzarla.</span>
      </span>
    </div>`;

  // Camino rápido: pegar el enlace de la cifra y que se rellene todo. Va ARRIBA
  // porque es lo que resuelve el caso en un gesto; el formulario de abajo queda
  // para retocar o para las canciones que no están en ninguna web.
  const importHTML = `
    <div class="newsong-import">
      <label class="newsong-import-label" for="ns-url">Buscar letra y acordes, o pegar un enlace</label>
      <div class="newsong-import-row">
        <input type="text" id="ns-url" class="gi-edit-input newsong-import-input"
               placeholder="Título de la canción, o enlace de la cifra o de YouTube…" spellcheck="false" autocomplete="off">
        <button type="button" class="gi-edit-btn save newsong-import-btn" data-action="import-url">Buscar</button>
      </div>
      <div class="newsong-results" role="listbox" aria-label="Canciones encontradas" hidden></div>
      <div class="newsong-yt" hidden></div>
      <span class="newsong-import-hint">Escribe el título y elige la canción: se abre su cifra para copiarla y pegarla en «Letra» (los acordes quedan en su sílaba y el tono se rellena solo). Con un enlace de YouTube, el audio se descarga al guardar como «Pista original» y se calculan BPM y tono.</span>
      <div class="newsong-import-row newsong-import-row--file">
        <button type="button" class="gi-edit-btn newsong-file-btn" data-action="import-file">Importar archivos…</button>
        <span class="newsong-import-hint">ChordPro (.cho, .crd, .pro), OpenSong o texto con acordes. Elige varios para traer tu repertorio de golpe.</span>
        <input type="file" id="ns-file" multiple hidden accept=".cho,.crd,.chopro,.chordpro,.pro,.txt,.xml,text/plain,*/*">
      </div>
      <div class="newsong-import-row newsong-import-row--file newsong-import-row--mt">
        <button type="button" class="gi-edit-btn newsong-file-btn" data-action="import-mt-folder">Multitrack: carpeta…</button>
        <button type="button" class="gi-edit-btn newsong-file-btn" data-action="import-mt-zip">Multitrack: ZIP…</button>
        <button type="button" class="gi-edit-btn newsong-file-btn" data-action="import-mt-lib" title="Mis carpetas de multitracks">Mis carpetas…</button>
        <span class="newsong-import-hint">MultiTracks, Loop Community u otro: crea la canción con sus pistas y la secuencia para Pads (click a la izquierda).</span>
      </div>
    </div>`;

  const overlay = document.createElement('div');
  overlay.className = 'stems-newsong-overlay';
  overlay.innerHTML = `<div class="stems-newsong-modal">${headerHTML}${importHTML}${songEditFormHTML(newSong, { placeholderForNewSong: true, showLyrics: true })}</div>`;
  document.body.appendChild(overlay);
  const modal = overlay.querySelector('.stems-newsong-modal');

  const pop = pushModal(() => close(), modal);
  const close = () => { try { pop(); } catch (_) {} overlay.remove(); };

  setTimeout(() => { try { modal.querySelector('.edit-title').focus(); } catch (_) {} }, 40);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  // Pegar letra aquí la limpia igual que en el editor grande: invisibles,
  // homoglifos cirílicos de las webs de letras, espacios raros y basura de
  // cabecera. No reordena nada — eso solo pasa al importar por enlace.
  const lyricsEl = modal.querySelector('.edit-lyrics');
  if (lyricsEl) {
    lyricsEl.addEventListener('paste', (e) => {
      const crudo = e.clipboardData?.getData('text/plain');
      if (!crudo) return;
      tonoDelTexto(crudo);
      const limpio = cleanPastedLyrics(crudo);
      if (limpio === crudo) return;
      e.preventDefault();
      const a = lyricsEl.selectionStart, b = lyricsEl.selectionEnd;
      lyricsEl.value = lyricsEl.value.slice(0, a) + limpio + lyricsEl.value.slice(b);
      lyricsEl.selectionStart = lyricsEl.selectionEnd = a + limpio.length;
    });
  }

  // Las cifras copiadas de la web traen el tono arriba («Tom: G», «Tono: Am»).
  function tonoDelTexto(txt) {
    const m = String(txt || '').match(/^\s*(?:tom|tono|tonalidad|key)\s*[:：]\s*([A-G](?:#|b)?m?)(?=[\s)(,.]|$)/im);
    if (!m) return;
    const keyEl = modal.querySelector('.edit-key');
    if (keyEl && !keyEl.value && [...keyEl.options].some((o) => o.value === m[1])) keyEl.value = m[1];
  }

  // ── Importar por enlace ──────────────────────────────────────────────────
  const urlEl = modal.querySelector('#ns-url');
  const importBtn = modal.querySelector('[data-action="import-url"]');

  // Rellena un campo SOLO si está vacío: lo que el usuario ya escribió manda
  // sobre lo que traiga la web.
  const rellenar = (sel, valor) => {
    const el = modal.querySelector(sel);
    if (!el || !valor) return;
    if (String(el.value || '').trim()) return;
    el.value = valor;
  };

  async function importar(forced) {
    const url = String(forced || urlEl.value || '').trim();
    if (!url) { urlEl.focus(); return; }
    if (isYoutube(url)) { await usarYoutube(url); return; }
    if (!/^https?:\/\//i.test(url)) { await buscar(url, { manual: true }); return; }
    const etiqueta = importBtn.textContent;
    importBtn.textContent = 'Importando…';
    importBtn.disabled = true;
    try {
      if (!window.electronAPI?.fetchChordUrl) throw new Error('No disponible en modo navegador');
      const html = await window.electronAPI.fetchChordUrl(url);
      const p = parseChordPage(url, html);
      if (!p.lyrics || !p.lyrics.trim()) throw new Error('No se encontró la letra en esa página');

      rellenar('.edit-title', p.title);
      rellenar('.edit-artist', p.artist);
      // El tono solo se aplica si el <select> tiene esa opción exacta.
      if (p.key) {
        const keyEl = modal.querySelector('.edit-key');
        if (keyEl && !keyEl.value && [...keyEl.options].some(o => o.value === p.key)) keyEl.value = p.key;
      }
      // Al importar SÍ se repara entera: el enlace trae la alineación intacta,
      // así que cada acorde se puede anclar a su sílaba con certeza. Es la
      // diferencia con copiar y pegar de la página, donde esa información ya
      // viene destruida.
      if (lyricsEl) {
        const reparada = repairLyrics(p.lyrics);
        if (lyricsEl.value.trim() && lyricsEl.value.trim() !== reparada.trim()) {
          const ok = await confirmDialogAsync({
            title: 'Reemplazar la letra',
            message: 'Ya hay letra escrita en el formulario. ¿La reemplazo con la importada del enlace?',
            confirmLabel: 'Reemplazar',
            danger: false,
          });
          if (!ok) return;
        }
        lyricsEl.value = reparada;
      }
      ocultarResultados();
      window.showToast?.(`✓ «${p.title || 'Canción'}» importada de ${new URL(url).hostname}.`, 'success');
    } catch (err) {
      if (/\b403\b/.test(String(err?.message || err))) { abrirParaCopiar(url); return; }
      window.showToast?.('No se pudo importar: ' + (err?.message || err), 'error');
    } finally {
      importBtn.textContent = etiqueta;
      importBtn.disabled = false;
    }
  }

  // ── Buscar la cifra por título y enlace de YouTube ───────────────────────
  const resultsEl = modal.querySelector('.newsong-results');
  const ytEl = modal.querySelector('.newsong-yt');
  const escH = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const isYoutube = (u) => /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be|music\.youtube\.com)\//i.test(u);
  let pendingYt = null;      // enlace de YouTube a descargar al guardar
  let lastQuery = '';
  let searchSeq = 0;
  const ocultarResultados = () => { if (resultsEl) { resultsEl.hidden = true; resultsEl.innerHTML = ''; } };

  async function buscar(q, { manual = false, artist = '' } = {}) {
    q = String(q || '').trim();
    if (q.length < 3 || !window.electronAPI?.searchChords || !resultsEl) return;
    const key = norm(q + ' ' + artist);
    if (!manual && key === lastQuery) return;
    lastQuery = key;
    const my = ++searchSeq;
    resultsEl.hidden = false;
    resultsEl.innerHTML = '<div class="newsong-results-msg">Buscando en Cifra Club…</div>';
    let list = [];
    try { list = await window.electronAPI.searchChords(artist ? `${q} ${artist}` : q); }
    catch (err) { if (my === searchSeq) resultsEl.innerHTML = `<div class="newsong-results-msg">No se pudo buscar: ${escH(err?.message || err)}</div>`; return; }
    if (my !== searchSeq) return;
    // Primero las del mismo artista (si se sabe) y las de título parecido.
    const nq = norm(q), na = norm(artist);
    const score = (r) => (na && norm(r.artist).includes(na) ? 2 : 0) + (norm(r.title) === nq ? 2 : nq.includes(norm(r.title)) || norm(r.title).includes(nq) ? 1 : 0);
    list = list.map((r, i) => ({ r, s: score(r) - i * 0.01 })).sort((a, b) => b.s - a.s).map((x) => x.r).slice(0, 6);
    if (!list.length) { resultsEl.innerHTML = '<div class="newsong-results-msg">No apareció en Cifra Club.</div>' + masFuentes(q, artist); return; }
    resultsEl.innerHTML = `<div class="newsong-results-msg">Elige la canción: se abre su cifra para copiarla.</div>` + list.map((r) => `
      <button type="button" class="newsong-result" role="option" data-pick="${escH(r.url)}" data-title="${escH(r.title)}" data-artist="${escH(r.artist)}">
        <span class="newsong-result-ph" aria-hidden="true">♪</span>
        <span class="newsong-result-txt"><b>${escH(r.title)}</b><small>${escH(r.artist)}</small></span>
        <span class="newsong-result-go">Abrir</span>
      </button>`).join('') + masFuentes(q, artist);
  }

  // La misma búsqueda en las webs (se abre en el navegador).
  function masFuentes(q, artist) {
    const qq = encodeURIComponent(artist ? `${q} ${artist}` : q);
    return `<div class="newsong-more">Buscar también en:
      <button type="button" class="newsong-more-btn" data-open="https://acordes.lacuerda.net/busca.php?exp=${qq}">lacuerda.net</button>
      <button type="button" class="newsong-more-btn" data-open="https://www.cifraclub.com/?q=${qq}">Cifra Club</button>
    </div>`;
  }

  // Título del vídeo → «Artista - Canción (Video Oficial)» → canción y artista limpios.
  function limpiarTituloYt(title, author) {
    let t = String(title || '').replace(/[([{][^)\]}]*[)\]}]/g, ' ');
    t = t.replace(/\b(video|v[ií]deo|audio|lyric|lyrics|letra|official|oficial|en vivo|live|videoclip|hd|4k|ft\.?|feat\.?)\b.*$/i, '').trim();
    let artist = String(author || '').replace(/\s*(vevo|- topic|oficial|official|music|tv)\s*$/i, '').trim();
    const parts = t.split(/\s+[-–—|]\s+/).map((x) => x.trim()).filter(Boolean);
    if (parts.length >= 2) { artist = parts[0]; t = parts.slice(1).join(' '); }
    return { title: t.replace(/\s+/g, ' ').replace(/[-–—|,:\s]+$/, '').trim(), artist };
  }

  async function usarYoutube(url) {
    pendingYt = url;
    if (ytEl) {
      ytEl.hidden = false;
      ytEl.innerHTML = `<span class="newsong-yt-ic" aria-hidden="true">▶</span><span class="newsong-yt-txt"><b>Pista original desde YouTube</b><small>Se descargará en segundo plano al guardar la canción.</small></span><button type="button" class="newsong-yt-x" data-action="yt-clear" title="No descargar">✕</button>`;
    }
    const info = await window.electronAPI?.youtubeInfo?.(url).catch(() => null);
    if (pendingYt !== url) return;
    if (!info) return;
    const { title, artist } = limpiarTituloYt(info.title, info.author);
    const small = ytEl && ytEl.querySelector('small');
    if (small) small.textContent = `«${info.title}» — se descargará en segundo plano al guardar.`;
    const titleEl = modal.querySelector('.edit-title');
    if (titleEl && title && (!titleEl.value.trim() || titleEl.value.trim() === 'Nueva Canción')) titleEl.value = title;
    rellenar('.edit-artist', artist);
    // Y si aún no hay letra, se busca su cifra.
    if (title && !(lyricsEl && lyricsEl.value.trim())) await buscar(title, { artist, manual: true });
  }

  // Abrir la cifra en el navegador para copiarla y pegarla en «Letra» (la app la
  // limpia y deja cada acorde sobre su sílaba al pegar).
  function abrirParaCopiar(url, meta = {}) {
    try { window.electronAPI?.openExternal?.(url); } catch (_) {}
    const titleEl = modal.querySelector('.edit-title');
    if (titleEl && meta.title && (!titleEl.value.trim() || titleEl.value.trim() === 'Nueva Canción')) titleEl.value = meta.title;
    rellenar('.edit-artist', meta.artist);
    if (resultsEl) {
      resultsEl.hidden = false;
      resultsEl.innerHTML = `<div class="newsong-results-msg newsong-results-msg--steps"><b>Se abrió la cifra en tu navegador.</b> Copia desde el tono («Tom» o «Tono») hasta el final y pégala abajo, en «Letra»: los acordes quedan sobre su sílaba y el tono se rellena solo.</div>`;
    }
    setTimeout(() => { try { lyricsEl && lyricsEl.focus(); } catch (_) {} }, 300);
  }
  if (resultsEl) resultsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick]');
    if (b) { abrirParaCopiar(b.dataset.pick, { title: b.dataset.title, artist: b.dataset.artist }); return; }
    const o = e.target.closest('[data-open]');
    if (o) { try { window.electronAPI?.openExternal?.(o.dataset.open); } catch (_) {} }
  });
  if (ytEl) ytEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-action="yt-clear"]')) { pendingYt = null; ytEl.hidden = true; ytEl.innerHTML = ''; }
  });

  // Escribir busca solo (con una pausa); pegar un enlace lo usa al momento.
  let typing = 0;
  if (urlEl) {
    urlEl.addEventListener('input', () => {
      clearTimeout(typing);
      const v = urlEl.value.trim();
      if (!v) { ocultarResultados(); return; }
      if (/^https?:\/\//i.test(v)) { typing = setTimeout(() => importar(v), 250); return; }
      typing = setTimeout(() => buscar(v), 450);
    });
  }
  // Escribir el título (sin letra todavía) también propone la cifra.
  const titleInput = modal.querySelector('.edit-title');
  if (titleInput) titleInput.addEventListener('blur', () => {
    const t = titleInput.value.trim();
    if (!t || t === 'Nueva Canción') return;
    if (lyricsEl && lyricsEl.value.trim()) return;
    if (urlEl && urlEl.value.trim()) return;
    buscar(t, { artist: modal.querySelector('.edit-artist')?.value.trim() || '' });
  });

  // ── Importar desde archivos (ChordPro, OpenSong, texto con acordes) ──────
  const fileEl = modal.querySelector('#ns-file');
  // UTF-8 y, si el archivo es antiguo (Windows-1252), se relee así para no romper tildes.
  const readText = async (file) => {
    const buf = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (_) { return new TextDecoder('windows-1252').decode(buf); }
  };
  const parsedFrom = async (file) => {
    const p = parseSongFile(file.name, await readText(file));
    p.lyrics = repairLyrics(p.lyrics || '');     // «acordes encima» → acordes en línea
    // OpenSong sangra cada línea una columna (el hueco del n.º de estrofa): fuera tras unir los acordes.
    if (p.format === 'OpenSong') p.lyrics = p.lyrics.replace(/^ (?=\S)/gm, '');
    return p;
  };
  async function importarArchivos(files) {
    const list = [...files].filter((f) => f.size > 0 && f.size < 2 * 1024 * 1024);
    if (!list.length) { window.showToast?.('Esos archivos están vacíos o no son de texto.', 'error'); return; }
    try {
      if (list.length === 1) {
        // Uno solo: rellena el formulario para revisarlo antes de guardar.
        const p = await parsedFrom(list[0]);
        if (!p.lyrics.trim()) throw new Error('el archivo no trae letra');
        const titleEl = modal.querySelector('.edit-title');
        if (titleEl && p.title && (!titleEl.value.trim() || titleEl.value.trim() === 'Nueva Canción')) titleEl.value = p.title;
        rellenar('.edit-artist', p.artist);
        rellenar('.edit-bpm', p.bpm);
        if (p.key) {
          const keyEl = modal.querySelector('.edit-key');
          if (keyEl && !keyEl.value && [...keyEl.options].some(o => o.value === p.key)) keyEl.value = p.key;
        }
        if (lyricsEl) {
          if (lyricsEl.value.trim() && lyricsEl.value.trim() !== p.lyrics.trim()) {
            const ok = await confirmDialogAsync({ title: 'Reemplazar la letra', message: 'Ya hay letra escrita en el formulario. ¿La reemplazo con la del archivo?', confirmLabel: 'Reemplazar', danger: false });
            if (!ok) return;
          }
          lyricsEl.value = p.lyrics;
        }
        window.showToast?.(`✓ «${p.title || list[0].name}» leída (${p.format}). Revísala y guarda.`, 'success');
        return;
      }
      // Varios: cada archivo es una canción. Se crean todas de una vez.
      const ok = await confirmDialogAsync({ title: 'Importar canciones', message: `¿Crear ${list.length} canciones a partir de estos archivos? Podrás editarlas después.`, confirmLabel: `Importar ${list.length}`, danger: false });
      if (!ok) return;
      let hechas = 0, vacias = 0;
      for (const [i, f] of list.entries()) {
        if (!requireRoom('songs', getSongs().length)) break;        // tope del plan
        let p;
        try { p = await parsedFrom(f); } catch (_) { vacias++; continue; }
        if (!p.lyrics.trim()) { vacias++; continue; }
        const song = {
          id: `song_${Date.now()}_${i}`, addedAt: Date.now(),
          title: p.title || f.name, artist: p.artist || '', bpm: p.bpm || '', key: p.key || '',
          genre: defaults.genre || 'adoracion', tags: [], audio: { sequence: null, original: null },
          timeSig: '4/4', lyrics: p.lyrics,
        };
        if (defaults.libraryId) song.libraryId = defaults.libraryId;
        applyLibrarySelection(modal, song);
        try { onSaved && onSaved(song); hechas++; } catch (err) { console.error('No se pudo crear la canción importada:', err); }
      }
      window.showToast?.(`✓ ${hechas} ${hechas === 1 ? 'canción importada' : 'canciones importadas'}${vacias ? ` · ${vacias} sin letra, omitidas` : ''}.`, hechas ? 'success' : 'error');
      if (hechas) close();
    } catch (err) {
      window.showToast?.('No se pudo importar: ' + (err?.message || err), 'error');
    }
  }
  if (fileEl) fileEl.addEventListener('change', () => { const fs = fileEl.files; if (fs && fs.length) importarArchivos(fs); fileEl.value = ''; });

  if (urlEl) urlEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); importar(); }
  });

  modal.addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action === 'import-url') { importar(); return; }
    if (action === 'import-file') { fileEl && fileEl.click(); return; }
    if (action === 'import-mt-lib') { close(); import('../stems/multitrackLibrary.js').then((m) => m.openMultitrackLibrary()); return; }
    if (action === 'import-mt-folder' || action === 'import-mt-zip') { close(); import('../stems/multitrackPack.js').then((m) => m.importMultitrack(action === 'import-mt-zip' ? 'zip' : 'folder')); return; }
    if (action === 'edit-cancel') { close(); return; }
    if (action !== 'edit-save') return;
    const titleEl = modal.querySelector('.edit-title');
    const t = titleEl.value.trim();
    if (!t) { titleEl.focus(); return; }
    newSong.title = t;
    newSong.artist = modal.querySelector('.edit-artist').value.trim();
    newSong.bpm = modal.querySelector('.edit-bpm').value.trim();
    newSong.key = modal.querySelector('.edit-key').value;
    {
      const sk = modal.querySelector('.edit-singerkeys');
      if (sk && sk.value.trim()) newSong.singerKeys = cleanSingerKeys(sk.value);
    }
    newSong.timeSig = modal.querySelector('.edit-timesig')?.value || '4/4';
    newSong.genre = modal.querySelector('.edit-genre').value;
    const tagsEl = modal.querySelector('.edit-tags');
    newSong.tags = tagsEl ? tagsEl.value.split(',').map(s => s.trim()).filter(Boolean) : [];
    const letra = lyricsEl ? lyricsEl.value.trim() : '';
    if (letra) newSong.lyrics = letra;
    applyLibrarySelection(modal, newSong);
    if (pendingYt) newSong.youtubeUrl = pendingYt;
    try { onSaved && onSaved(newSong); } catch (err) { console.error('onSaved del modal de canción falló:', err); }
    close();
    // La pista original de YouTube se baja en segundo plano y queda guardada en la canción.
    if (pendingYt) {
      const persist = () => {
        try { window.electronAPI?.saveGiSetlist?.(getSongs()); } catch (_) {}
        window.dispatchEvent(new CustomEvent('livepads:songs-changed', { detail: { songId: newSong.id } }));
        completarBpmTono(newSong, persistSolo).then(() => analizarCancionNueva(newSong, persistSolo));
      };
      const persistSolo = () => {
        try { window.electronAPI?.saveGiSetlist?.(getSongs()); } catch (_) {}
        window.dispatchEvent(new CustomEvent('livepads:songs-changed', { detail: { songId: newSong.id } }));
      };
      downloadYoutubeInto(newSong, pendingYt, persist);
    }
  });
}
