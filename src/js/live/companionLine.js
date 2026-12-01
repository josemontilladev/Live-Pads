// ─────────────────────────────────────────────────────────────────────────
// Companion: la letra de los móviles sigue a la canción.
// Con la letra sincronizada de la pista que suena, se manda a los móviles qué línea
// se está cantando ({ songId, text, n, i, total }); allí se resalta y se centra.
// Solo se envía cuando cambia de línea (poco tráfico, también por internet) y sigue
// funcionando con LivePads minimizada (el mini reproductor).
// ─────────────────────────────────────────────────────────────────────────
import { whilePlaying } from '../audio/playClock.js';
import { getTrackAudio, getCurrentSong, getCurrentType } from '../audio/trackPlayer.js';
import { getLyricSync, lyricLines } from './lyricSyncStore.js';
import { isStandby } from './standby.js';

const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim();

let cache = { key: '', lines: null, ev: null };
let lastSig = '';
let stop = null;

function prepared(song, type) {
  const key = `${song.id}|${type}|${(song.lyrics || '').length}|${song.lyricSync && song.lyricSync[type] ? song.lyricSync[type].at : 0}`;
  if (cache.key === key) return cache;
  const lines = lyricLines(song.lyrics);
  const s = getLyricSync(song, type, lines.map((l) => l.text));
  cache = { key, lines, ev: s ? s.ev.slice().sort((a, b) => a[0] - b[0]) : null };
  return cache;
}

/** Línea que suena ahora → { songId, text, n, i, total } o null. Exportada para las pruebas. */
export function currentLine() {
  const song = getCurrentSong();
  const audio = getTrackAudio();
  if (!song || !audio || !song.lyrics) return null;
  const type = getCurrentType() === 'sequence' ? 'sequence' : 'original';
  const { lines, ev } = prepared(song, type);
  if (!ev || !ev.length || !lines.length) return null;
  const t = audio.currentTime || 0;
  let k = -1;
  for (let j = 0; j < ev.length; j++) { if (ev[j][0] <= t + 0.05) k = j; else break; }
  if (k < 0) return { songId: song.id, text: null };
  const i = ev[k][1];
  const L = lines[i];
  if (!L) return null;
  const want = norm(L.text);
  let n = 0;
  for (let j = 0; j < i; j++) if (norm(lines[j].text) === want) n++;
  return { songId: song.id, text: L.text, n, i, total: lines.length };
}

function tick() {
  if (isStandby() || !window.electronAPI?.companionPublishLine) return;
  let l;
  try { l = currentLine(); } catch (_) { return; }
  const sig = l ? `${l.songId}|${l.text == null ? '-' : l.i}` : '';
  if (sig === lastSig) return;
  lastSig = sig;
  window.electronAPI.companionPublishLine(l || { text: null }).catch(() => {});
}

export function initCompanionLine() {
  if (typeof stop === 'function') stop();
  // Sonando: 250 ms (una línea dura segundos: va de sobra). Parado: cada segundo.
  stop = whilePlaying(tick, 250, { idleMs: 1000 });
}
