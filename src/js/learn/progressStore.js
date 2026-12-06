// Progreso de «Entrena tu oído» como funciones puras sobre un estado JSON (quien llama lo guarda).
// Port de training_store.dart (TrainingStore) y gamify.dart (rangos, logros, ranking semanal).
//
// Estado (misma forma que en Dart; todos los campos son opcionales):
// {
//   ex: { [exerciseId]: { l1: { best, plays }, l2: {...} } },
//   xp,                      // XP total (si falta: correct × 10, como en Dart)
//   xpDays: { 'YYYY-MM-DD': xp },  // últimos 60 días
//   days: ['YYYY-MM-DD'],    // días con práctica (últimos 120)
//   bestStreak, sessions, perfect,
//   sessDays: { [hoy]: n },  // solo el día actual
//   groups: { [groupId]: n },
//   correct, total,
//   ach: { [achievementId]: 'YYYY-MM-DD' },
// }
// Las fechas «today» aceptan un Date (se usa su fecha local) o una clave 'YYYY-MM-DD'.

import { EXERCISES, GROUPS } from './exerciseBank.js';
import { UNLOCK_SCORE } from './session.js';

export const DAILY_GOAL_XP = 50; // meta diaria (≈ una sesión buena)
const XP_DAYS_KEEP = 60;
const DAYS_KEEP = 120;

// ── Fechas ───────────────────────────────────────────────────────────────────
const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' de la fecha local de [d] (o la propia clave si ya lo es). */
export function dayKey(d = new Date()) {
  if (typeof d === 'string') return d.slice(0, 10);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const keyToUtc = (k) => {
  const [y, m, d] = k.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const utcToKey = (t) => {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};
const addDays = (k, n) => utcToKey(keyToUtc(k) + n * 86400000);

/** Lunes de la semana de [d] (las semanas del ranking empiezan el lunes). */
export function weekKey(d = new Date()) {
  const k = dayKey(d);
  const weekday = new Date(keyToUtc(k)).getUTCDay() || 7; // lunes = 1 … domingo = 7 (como Dart)
  return addDays(k, -(weekday - 1));
}

// ── Lecturas ─────────────────────────────────────────────────────────────────
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : null);

export const emptyState = () => ({});
export const totalCorrect = (s) => num(s.correct) ?? 0;
export const totalAnswered = (s) => num(s.total) ?? 0;
export const best = (s, exId, level) => num(s.ex?.[exId]?.[`l${level}`]?.best) ?? 0;
export const plays = (s, exId, level) => num(s.ex?.[exId]?.[`l${level}`]?.plays) ?? 0;
export const isUnlocked = (s, exId, level) => level <= 1 || best(s, exId, level - 1) >= UNLOCK_SCORE;
export function exPlays(s, exId) {
  let n = 0;
  for (let l = 1; l <= 8; l++) n += plays(s, exId, l);
  return n;
}
/** Ejercicios distintos que ya se jugaron. */
export const exercisesPlayed = (s) => Object.keys(s.ex ?? {}).filter((k) => exPlays(s, k) > 0).length;

export const xpOf = (s) => num(s.xp) ?? totalCorrect(s) * 10;
export const xpOn = (s, day) => num(s.xpDays?.[day]) ?? 0;
export const todayXp = (s, today = new Date()) => xpOn(s, dayKey(today));

/** XP de la semana (lunes a domingo) que contiene [date]. */
export function weekXp(s, date = new Date()) {
  const start = weekKey(date);
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += xpOn(s, addDays(start, i));
  return sum;
}

export const sessionsToday = (s, today = new Date()) => num(s.sessDays?.[dayKey(today)]) ?? 0;
export function sessionsOf(s) {
  const v = num(s.sessions);
  if (v !== null) return v;
  return Object.keys(s.ex ?? {}).reduce((a, k) => a + exPlays(s, k), 0);
}
export const perfectSessions = (s) => num(s.perfect) ?? 0;
export function groupSessions(s) {
  const out = {};
  for (const [k, v] of Object.entries(s.groups ?? {})) out[k] = Math.trunc(Number(v)) || 0;
  return out;
}
export function achievementsOf(s) {
  const out = {};
  for (const [k, v] of Object.entries(s.ach ?? {})) out[k] = String(v);
  return out;
}

/** Racha: días seguidos con al menos una sesión (cuenta si practicaste hoy o ayer). */
export function streak(s, today = new Date()) {
  const set = new Set(s.days ?? []);
  let d = dayKey(today);
  if (!set.has(d)) d = addDays(d, -1);
  let n = 0;
  while (set.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export const bestStreak = (s, today = new Date()) => Math.max(num(s.bestStreak) ?? 0, streak(s, today));
export const practicedToday = (s, today = new Date()) => (s.days ?? []).includes(dayKey(today));

// ── Rangos ───────────────────────────────────────────────────────────────────
export const RANKS = [
  { name: 'Bronce', minXp: 0, color: '#CD7F32', icon: 'shield' },
  { name: 'Plata', minXp: 500, color: '#C0C7D1', icon: 'shield-half' },
  { name: 'Oro', minXp: 1500, color: '#FBBF24', icon: 'shield-check' },
  { name: 'Platino', minXp: 3500, color: '#5EEAD4', icon: 'gem' },
  { name: 'Diamante', minXp: 7000, color: '#60A5FA', icon: 'diamond' },
  { name: 'Leyenda', minXp: 12000, color: '#E879F9', icon: 'crown' },
];

export function rankOf(xp) {
  let r = RANKS[0];
  for (const x of RANKS) if (xp >= x.minXp) r = x;
  return r;
}
export const nextRank = (xp) => RANKS.find((r) => r.minXp > xp) ?? null;
/** Avance dentro del rango (0..1; 1 en el rango más alto). */
export function rankProgress(xp) {
  const r = rankOf(xp);
  const n = nextRank(xp);
  return n === null ? 1 : (xp - r.minXp) / (n.minXp - r.minXp);
}

// ── Nivel de músico ───────────────────────────────────────────────────────────
// Un nivel cada vez más largo: el 2 a los 100 XP, el 3 a los 300, el 4 a los 600…
// (nivel n desde 50·n·(n−1) XP). Una buena sesión da ~100 XP: los primeros niveles
// llegan enseguida y los siguientes piden constancia.
export const levelStart = (n) => 50 * n * (n - 1);
export function musicianLevel(xp) {
  const x = Math.max(0, Number(xp) || 0);
  let n = 1;
  while (levelStart(n + 1) <= x) n++;
  const from = levelStart(n), to = levelStart(n + 1);
  return { level: n, xpInLevel: x - from, xpForNext: to - from, toNext: to - x, pct: (x - from) / (to - from) };
}

// ── Logros ───────────────────────────────────────────────────────────────────
const masteredAny = (s) => EXERCISES.some((e) => {
  for (let l = 1; l <= e.levels; l++) if (best(s, e.id, l) < UNLOCK_SCORE) return false;
  return true;
});
const groupsPlayed = (s) => Object.keys(groupSessions(s)).length;

export const ACHIEVEMENTS = [
  { id: 'primera', title: 'Primer paso', desc: 'Termina tu primera sesión', icon: 'footprints', check: (s) => sessionsOf(s) >= 1 },
  { id: 'perfecto', title: 'Perfecto', desc: 'Saca 10 de 10 en una sesión', icon: 'star', check: (s) => perfectSessions(s) >= 1 },
  { id: 'perfecto5', title: 'Oído fino', desc: 'Cinco sesiones perfectas', icon: 'sparkles', check: (s) => perfectSessions(s) >= 5 },
  { id: 'racha3', title: 'En marcha', desc: '3 días seguidos practicando', icon: 'flame', check: (s, t) => bestStreak(s, t) >= 3 },
  { id: 'racha7', title: 'Una semana', desc: '7 días seguidos practicando', icon: 'flame', check: (s, t) => bestStreak(s, t) >= 7 },
  { id: 'racha30', title: 'Imparable', desc: '30 días seguidos practicando', icon: 'flame', check: (s, t) => bestStreak(s, t) >= 30 },
  { id: 'meta', title: 'Meta cumplida', desc: `Llega a la meta diaria de ${DAILY_GOAL_XP} XP`, icon: 'target', check: (s, t) => todayXp(s, t) >= DAILY_GOAL_XP },
  { id: 'maraton', title: 'Maratón', desc: '3 sesiones en un mismo día', icon: 'zap', check: (s, t) => sessionsToday(s, t) >= 3 },
  { id: 'aciertos100', title: 'Cien aciertos', desc: '100 respuestas correctas', icon: 'circle-check', check: (s) => totalCorrect(s) >= 100 },
  { id: 'aciertos500', title: 'Quinientos', desc: '500 respuestas correctas', icon: 'badge-check', check: (s) => totalCorrect(s) >= 500 },
  { id: 'aciertos1000', title: 'Mil aciertos', desc: '1000 respuestas correctas', icon: 'trophy', check: (s) => totalCorrect(s) >= 1000 },
  { id: 'explorador', title: 'Explorador', desc: 'Prueba 10 ejercicios distintos', icon: 'compass', check: (s) => exercisesPlayed(s) >= 10 },
  { id: 'todoterreno', title: 'Todoterreno', desc: `Practica todos los temas (${GROUPS.length})`, icon: 'layout-grid', check: (s) => groupsPlayed(s) >= GROUPS.length },
  { id: 'maestro', title: 'Maestro', desc: 'Completa todos los niveles de un ejercicio', icon: 'graduation-cap', check: masteredAny },
  { id: 'voz', title: 'Voz afinada', desc: '5 sesiones de canto', icon: 'mic-vocal', check: (s) => (groupSessions(s).voz ?? 0) >= 5 },
  { id: 'ritmo', title: 'Ritmo de acero', desc: '5 sesiones de ritmo', icon: 'drum', check: (s) => (groupSessions(s).ritmo ?? 0) >= 5 },
  { id: 'oro', title: 'Rango Oro', desc: `Llega a ${RANKS[2].minXp} XP`, icon: 'shield-check', check: (s) => xpOf(s) >= RANKS[2].minXp },
];

const publicAch = ({ id, title, desc, icon }) => ({ id, title, desc, icon });

/** Logros que se cumplen y aún no están guardados (sin modificar el estado). */
export function pendingAchievements(s, today = new Date()) {
  const have = s.ach ?? {};
  return ACHIEVEMENTS.filter((a) => !(a.id in have) && a.check(s, today)).map(publicAch);
}

// ── Guardar una sesión ───────────────────────────────────────────────────────
/**
 * Registra una sesión y devuelve { state, gained } con un estado nuevo (no modifica el recibido).
 * info = { exerciseId, group, level, correct, total, levels?, unlocked? }
 *   levels: niveles del ejercicio (si falta, se toma del catálogo); unlocked (boolean) fuerza si esta sesión
 *   desbloqueó el siguiente nivel (si falta, se calcula como Dart: correct ≥ 8, mejor previo < 8 y no es el último).
 * XP: 10 por acierto, +20 si es perfecta, +15 si desbloquea nivel.
 * gained = { xp, perfect, unlockedLevel, todayBefore, todayAfter, reachedGoal, achievements: [{ id, title, desc, icon }] }
 */
export function recordSession(state, info, today = new Date()) {
  const s = JSON.parse(JSON.stringify(state ?? {}));
  const { exerciseId, group = null, level, correct, total } = info;
  const day = dayKey(today);
  const levels = info.levels ?? EXERCISES.find((e) => e.id === exerciseId)?.levels ?? 1;

  s.ex ??= {};
  s.ex[exerciseId] ??= {};
  const l = (s.ex[exerciseId][`l${level}`] ??= {});
  const prevBest = num(l.best) ?? 0;
  const unlockedLevel = typeof info.unlocked === 'boolean'
    ? info.unlocked
    : correct >= UNLOCK_SCORE && prevBest < UNLOCK_SCORE && level < levels;
  const perfect = correct === total;
  const gainedXp = correct * 10 + (perfect ? 20 : 0) + (unlockedLevel ? 15 : 0);
  const before = xpOn(s, day);
  // Dart lee el respaldo legado de «sessions» (suma de plays) después de sumar esta jugada, y una tienda nueva
  // contaba la 1ª sesión doble; aquí se lee antes.
  const prevSessions = sessionsOf(s);

  l.best = correct > prevBest ? correct : prevBest;
  // Lo último que practicó: «Para ti» propone seguir por ahí.
  s.last = { ex: exerciseId, level, day };
  l.plays = (num(l.plays) ?? 0) + 1;
  s.xp = xpOf(s) + gainedXp;
  s.xpDays ??= {};
  s.xpDays[day] = before + gainedXp;
  // Solo se guardan los últimos ~60 días de XP
  const xpKeys = Object.keys(s.xpDays).sort();
  if (xpKeys.length > XP_DAYS_KEEP) for (const k of xpKeys.slice(0, xpKeys.length - XP_DAYS_KEEP)) delete s.xpDays[k];
  const sess = s.sessDays ?? {};
  s.sessDays = { [day]: (num(sess[day]) ?? 0) + 1 };
  s.sessions = prevSessions + 1;
  if (perfect) s.perfect = perfectSessions(s) + 1;
  if (group != null) {
    s.groups ??= {};
    s.groups[group] = (num(s.groups[group]) ?? 0) + 1;
  }
  s.correct = totalCorrect(s) + correct;
  s.total = totalAnswered(s) + total;
  const days = [...(s.days ?? [])];
  if (!days.includes(day)) days.push(day);
  s.days = days.length > DAYS_KEEP ? days.slice(days.length - DAYS_KEEP) : days;
  s.bestStreak = bestStreak(s, day);

  const fresh = pendingAchievements(s, day);
  if (fresh.length) {
    s.ach ??= {};
    for (const a of fresh) if (!(a.id in s.ach)) s.ach[a.id] = day;
  }

  return {
    state: s,
    gained: {
      xp: gainedXp,
      perfect,
      unlockedLevel,
      todayBefore: before,
      todayAfter: before + gainedXp,
      reachedGoal: before < DAILY_GOAL_XP && before + gainedXp >= DAILY_GOAL_XP,
      achievements: fresh,
    },
  };
}

/** Lo que se envía al ranking semanal del equipo: { week, weekXp, xp, streak }. */
export function weeklyPayload(s, date = new Date()) {
  return { week: weekKey(date), weekXp: weekXp(s, date), xp: xpOf(s), streak: streak(s, date) };
}
