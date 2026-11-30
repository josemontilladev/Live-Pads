// Qué le falta o qué tiene dudoso cada canción («Canciones por revisar»).
// Solo mira los datos guardados (no abre audio): se calcula al instante para toda la
// librería. Cada aviso trae la acción que lo arregla.
//
//   reviewSong(song) → [{ id, text, act, weight }]
//     act: 'sync' (sincronizar la letra) · 'review' (abrir la letra sincronizada)
//          'analyze' (pulsos, acordes y secciones) · 'detect' (tono y BPM del audio)
//          'transpose' (pasar la letra al tono de la tarjeta) · null (solo informa)

import { lyricLines, getLyricSync, syncState } from '../live/lyricSyncStore.js';
import { markersFor } from './markers.js';
import { keyOfLyrics, keyShift, chordsOfLyrics } from '../utils/chordKey.js';

/** Pista con la que se trabaja: la original si hay; si no, la secuencia. */
export function mainSlot(song) {
  const a = (song && song.audio) || {};
  return a.original ? 'original' : a.sequence ? 'sequence' : null;
}

export function reviewSong(song) {
  const out = [];
  if (!song) return out;
  const slot = mainSlot(song);
  const lyrics = String(song.lyrics || '');
  const nLines = lyrics.trim() ? lyricLines(lyrics).length : 0;
  const hasOriginal = !!(song.audio && song.audio.original);

  if (!slot) out.push({ id: 'audio', text: 'Sin pista (ni secuencia ni original)', act: null, weight: 1 });
  if (!lyrics.trim()) out.push({ id: 'lyrics', text: 'Sin letra', act: null, weight: 1 });

  const noKey = !String(song.key || '').trim(), noBpm = !String(song.bpm || '').trim();
  if (noKey || noBpm) {
    const what = noKey && noBpm ? 'tono ni BPM' : noKey ? 'tono' : 'BPM';
    out.push({ id: 'keybpm', text: `Sin ${what}`, act: hasOriginal ? 'detect' : null, weight: 2 });
  }

  if (lyrics.trim()) {
    const chords = chordsOfLyrics(lyrics);
    if (!chords.length) out.push({ id: 'chords', text: 'Letra sin acordes', act: null, weight: 1 });
    else if (!noKey) {
      const k = keyOfLyrics(lyrics);
      const d = k ? keyShift(k.name, song.key) : null;
      // Una cuarta/quinta es ambigua (I↔V): no se avisa.
      if (d && Math.abs(d) !== 5) out.push({ id: 'cifrakey', text: `La cifra está en ${k.name} y la tarjeta en ${song.key}`, act: 'transpose', weight: 3, from: k.name, shift: d });
    }
  }

  if (slot && nLines >= 4) {
    const st = syncState(song, slot);
    if (!st) out.push({ id: 'nosync', text: 'Letra sin sincronizar', act: 'sync', weight: 3 });
    else if (st === 'old') out.push({ id: 'oldsync', text: 'La letra cambió desde que se sincronizó', act: 'sync', weight: 3 });
    else {
      const s = getLyricSync(song, slot);
      const n = s && Array.isArray(s.ev) ? s.ev.filter((e) => e[2] === 0).length : 0;
      if (n) out.push({ id: 'check', text: `${n} ${n === 1 ? 'línea' : 'líneas'} de la letra por revisar`, act: 'review', weight: 2 + Math.min(3, n / 4) });
    }
  }
  if (slot && !markersFor(song, slot).length) out.push({ id: 'nosections', text: 'Sin secciones', act: 'analyze', weight: 3 });
  return out;
}

/** Toda la librería: solo las canciones con algo, las más necesitadas primero. */
export function reviewLibrary(songs) {
  return (songs || [])
    .map((song) => ({ song, issues: reviewSong(song) }))
    .filter((r) => r.issues.length)
    .sort((a, b) => b.issues.reduce((s, i) => s + i.weight, 0) - a.issues.reduce((s, i) => s + i.weight, 0) || String(a.song.title).localeCompare(String(b.song.title)));
}
