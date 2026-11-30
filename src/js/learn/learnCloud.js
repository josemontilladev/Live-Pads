// ─────────────────────────────────────────────────────────────────────────
// Ranking semanal de ejercicios del equipo: el mismo que GI App (misma librería y misma API).
//   POST {API}/gi/xp/{libraryId}  { week, weekXp, xp, streak }  (Authorization: Bearer <sesión>)
//   GET  {API}/gi/xp/{libraryId}  → { entries: { userId: { name, week, weekXp, xp, streak, … } } }
// Sin sesión o sin internet no pasa nada: el progreso sigue guardado en este equipo.
// ─────────────────────────────────────────────────────────────────────────

import { getValidToken, isLoggedIn, getUser } from '../cloud/supabase.js';
import { getActiveLibraryId } from '../cloud/libraries.js';

export const API_BASE = 'https://gi-setlist.vercel.app/api';

async function call(method, body) {
  if (!isLoggedIn()) return { ok: false, reason: 'login' };
  const lib = getActiveLibraryId();
  if (!lib) return { ok: false, reason: 'library' };
  const token = await getValidToken().catch(() => null);
  if (!token) return { ok: false, reason: 'login' };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch(`${API_BASE}/gi/xp/${encodeURIComponent(lib)}`, {
      method, signal: ctl.signal,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) return { ok: false, reason: 'server', status: res.status };
    return { ok: true, data: method === 'GET' ? await res.json() : null };
  } catch (e) {
    return { ok: false, reason: 'network' };
  } finally { clearTimeout(timer); }
}

/** Sube la XP de la semana (lo llama el progreso al terminar cada sesión). */
export function pushXp({ week, weekXp, xp, streak }) {
  return call('POST', { week, weekXp, xp, streak });
}

/** Ranking del equipo para la semana `week`: [{ id, name, weekXp, xp, streak, me }] ordenado. */
export async function xpBoard(week) {
  const r = await call('GET');
  if (!r.ok) return r;
  const me = getUser() && getUser().id;
  const entries = Object.entries((r.data && r.data.entries) || {}).map(([id, e]) => ({
    id, name: e.name || 'Miembro', weekXp: e.week === week ? Number(e.weekXp) || 0 : 0,
    xp: Number(e.xp) || 0, streak: Number(e.streak) || 0, me: id === me,
  }));
  entries.sort((a, b) => b.weekXp - a.weekXp || b.xp - a.xp);
  return { ok: true, entries };
}
