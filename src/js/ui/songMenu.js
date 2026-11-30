// Ítems de menú compartidos para gestionar el AUDIO y la CARÁTULA de una
// canción. Los usan el panel de Stems y las tarjetas de Pads (Librería +
// Servicio) para tener EXACTAMENTE las mismas opciones en los dos lados.
// `onAssigned(song)` lo provee cada contexto para persistir/refrescar a su
// manera (la Librería guarda getSongs() y repinta su card; el Servicio
// persiste el servicio y espeja a la librería; Stems refresca su panel).

import { assignFromYoutube } from './audioLoadMenu.js';
import { shouldCompress, compressToMp3, baseName, fmtMB } from '../audio/mp3Encode.js';

const ICO_UP  = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><path d="M12 19V6"/><path d="M5 12l7-7 7 7"/></svg>';
const ICO_YT  = '<svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><path d="M23 12s0-3.8-.5-5.6a3 3 0 0 0-2.1-2.1C18.6 3.8 12 3.8 12 3.8s-6.6 0-8.4.5A3 3 0 0 0 1.5 6.4C1 8.2 1 12 1 12s0 3.8.5 5.6a3 3 0 0 0 2.1 2.1c1.8.5 8.4.5 8.4.5s6.6 0 8.4-.5a3 3 0 0 0 2.1-2.1C23 15.8 23 12 23 12zM9.8 15.3V8.7l5.7 3.3-5.7 3.3z"/></svg>';
const ICO_IMG = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>';

// Sube un archivo local a un slot (copia a la librería, content-addressed) sin
// reproducirlo. Persiste/refresca vía onAssigned.
async function loadSlotFromFile(song, slot, onAssigned) {
  try {
    const file = await window.electronAPI.openAudioFile();
    if (!file || !file.path) return;
    let url, note = '';
    if (shouldCompress(file.name) && file.buffer && window.electronAPI.assignStemsMix) {
      // WAV/AIFF/FLAC → MP3: la app y la nube pesan una fracción.
      window.showToast?.(`Comprimiendo «${file.name}» a MP3…`, 'info');
      const { buffer, before, after } = await compressToMp3(file.buffer);
      url = await window.electronAPI.assignStemsMix({ buffer, type: slot, name: baseName(file.name) });
      note = ` (${fmtMB(before)} → ${fmtMB(after)})`;
    } else {
      url = await window.electronAPI.assignAudioFile({ sourcePath: file.path, type: slot });
    }
    if (!song.audio) song.audio = {};
    song.audio[slot] = url;
    onAssigned?.(song);
    window.showToast?.(`✓ ${slot === 'original' ? 'Original' : 'Secuencia'} cargada en «${song.title}»${note}.`, 'success');
  } catch (e) {
    window.showToast?.('No se pudo cargar el audio: ' + (e.message || e), 'error');
  }
}

// Elige una imagen y la usa de carátula manual (local, no se sube a la nube —
// la web GI.Setlist saca su carátula del youtubeUrl).
async function replaceCover(song, onAssigned) {
  try {
    const url = await window.electronAPI.assignCoverFile();
    if (!url) return;
    song.cover = url;
    onAssigned?.(song);
    window.showToast?.('✓ Carátula actualizada.', 'success');
  } catch (e) {
    window.showToast?.('No se pudo cambiar la carátula: ' + (e.message || e), 'error');
  }
}

// Devuelve los ítems de audio/carátula listos para openCardMoreMenu.
// Pistas separadas de la canción (multitrack para practicar): se eligen cuáles
// cargar y se abren en Stems. Stems ya tiene su propia entrada (withStems: false).
const ICO_TRACKS = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" width="14" height="14"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="9" cy="6" r="1.6" fill="currentColor"/><circle cx="15" cy="12" r="1.6" fill="currentColor"/><circle cx="7" cy="18" r="1.6" fill="currentColor"/></svg>';
function openSongTracks(song) {
  import('../stems/songStems.js').then(({ openSongStemsDialog }) => openSongStemsDialog(song, {
    // app.js cambia a Stems y carga las elegidas.
    onLoad: (s, stems) => window.dispatchEvent(new CustomEvent('livepads:practice-song-stems', { detail: { song: s, stems } })),
  })).catch(() => {});
}

export function audioMenuItems(song, onAssigned, { withStems = true } = {}) {
  const hasSeq = !!(song.audio && song.audio.sequence);
  const hasOrig = !!(song.audio && song.audio.original);
  const nStems = Array.isArray(song.audio?.stems) ? song.audio.stems.filter((x) => x && x.url).length : 0;
  return [
    ...(withStems ? [{
      label: nStems ? `Pistas separadas (${nStems}) · practicar` : 'Subir pistas separadas (multitrack)…',
      icon: ICO_TRACKS, onSelect: () => openSongTracks(song),
    }] : []),
    { label: 'Grabar nota de voz para la banda', icon: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>', onSelect: () => import('./voiceNote.js').then((m) => m.recordVoiceNote(song, onAssigned)) },
    { label: 'Sacar la letra con IA…', icon: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h10M4 11h10M4 16h6"/><path d="M18 14v6M15 17h6"/></svg>', onSelect: () => import('../live/autoLyrics.js').then((m) => m.openAutoLyrics(song)) },
    { label: 'Sincronizar la letra…', icon: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h9M4 11h9M4 16h6"/><circle cx="18" cy="15" r="4"/><path d="M18 13v2l1.2 1"/></svg>', onSelect: () => import('../live/lyricSyncEditor.js').then((m) => m.openLyricSync(song)) },
    { label: 'Estudio de voces: melodía, 2.ª y 3.ª voz…', icon: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c3-6 5-6 8-2s5 4 10-4"/><path d="M3 11c3-5 6-5 9-1s5 3 9-3" opacity=".55"/></svg>', onSelect: () => import('../voices/voiceStudio.js').then((m) => m.openVoiceStudio(song)) },
    { label: 'Mapa de la canción (arreglos guardados)…', icon: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="5" height="12" rx="1"/><rect x="10" y="6" width="4" height="12" rx="1"/><rect x="16" y="6" width="5" height="12" rx="1"/></svg>', onSelect: () => import('./songMapEditor.js').then((m) => m.openSongMap(song)) },
    { label: 'Notas para la banda por sección…', icon: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H8l-4 4z"/><path d="M8 9h8M8 12h5"/></svg>', onSelect: () => import('../live/bandNotes.js').then((m) => m.openBandNotes(song)) },
    { label: (hasSeq ? 'Reemplazar' : 'Subir') + ' secuencia (archivo)', icon: ICO_UP, onSelect: () => loadSlotFromFile(song, 'sequence', onAssigned) },
    { label: (hasOrig ? 'Reemplazar' : 'Subir') + ' original (archivo)', icon: ICO_UP, onSelect: () => loadSlotFromFile(song, 'original', onAssigned) },
    { label: 'Original desde YouTube', icon: ICO_YT, onSelect: () => assignFromYoutube(song, onAssigned) },
    { label: (song.cover ? 'Reemplazar' : 'Poner') + ' carátula', icon: ICO_IMG, onSelect: () => replaceCover(song, onAssigned) },
  ];
}
