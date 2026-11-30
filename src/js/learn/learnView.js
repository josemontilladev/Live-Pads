// ─────────────────────────────────────────────────────────────────────────
// Pestaña «Aprender» (junto a Pads y Stems): lo mismo que «Aprender» de GI App.
//  · Ejercicios: 44 ejercicios de oído, ritmo, lectura, armonía, voz, instrumento y sonido,
//    con niveles, estrellas, XP, racha, rangos y logros.
//  · Cursos: cursos interactivos (lectura, ritmo, tablaturas, cifrado), cursos en vídeo y
//    cursos prácticos de texto.
//  · Recursos: guías interactivas, herramientas, biblioteca gratuita y canales recomendados.
// El progreso se guarda en este equipo y la XP de la semana suma al ranking del equipo (el
// mismo que GI App).
// ─────────────────────────────────────────────────────────────────────────

import { EXERCISES, GROUPS, ROLES, exerciseById, setLatinNames, getLatinNames } from './exerciseBank.js';
import { SESSION_LENGTH, UNLOCK_SCORE, starsFor } from './session.js';
import * as P from './progressStore.js';
import { COURSES } from './data/courses.js';
import { ICOURSES } from './data/icourses.js';
import { LIBRARY, RES_CATEGORIES, channelsFrom } from './data/resources.js';
import { runExercise } from './learnExercise.js';
import { openCourse, openICourse, openGuide, courseProgress, icourseProgress, renderMd } from './learnCourse.js';
import { pushXp, xpBoard } from './learnCloud.js';
import { getUser, onAuthChange } from '../cloud/supabase.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ld = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
const open = (url) => { try { window.electronAPI?.openExternal ? window.electronAPI.openExternal(url) : window.open(url, '_blank'); } catch (_) {} };

let root = null, host = null, dispose = null;
let tab = ld('livepads.learn.tab', 'exercises');
let role = ld('livepads.learn.role', '');

// ── Progreso (por usuario) ────────────────────────────────────────────────
const progKey = () => `livepads.learn.progress.${(getUser() && getUser().id) || 'local'}`;
const loadProg = () => ld(progKey(), P.emptyState());
const saveProg = (s) => sv(progKey(), s);

function recordResult(res) {
  const st = loadProg();
  const r = P.recordSession(st, res, new Date());
  saveProg(r.state);
  // Ranking del equipo (si hay sesión): la XP de la semana, como GI App.
  pushXp(P.weeklyPayload(r.state, new Date())).catch(() => {});
  return r;
}

// ── Navegación ────────────────────────────────────────────────────────────
const TOOLS = {
  metro: () => { goPads(); clickId('btn-metro-pads'); },
  tuner: () => { goPads(); clickId('btn-tuner-pads'); },
  chords: () => { goPads(); clickId('btn-chords-pads'); },
  chordscan: () => { goPads(); clickId('btn-chords-pads'); },
  tone: () => { goPads(); clickId('btn-piano-pads'); },
  scales: () => { goPads(); clickId('btn-piano-pads'); },
  transpose: () => { goPads(); },
  pad: () => { goPads(); },
  grooves: () => { goPads(); clickId('btn-grooves'); },
  guitar: () => { goPads(); clickId('btn-guitar'); },
};
function goPads() { document.querySelector('.ws-tab[data-workspace="pads"]')?.click(); }
function clickId(id) { setTimeout(() => document.getElementById(id)?.click(), 250); }

function go(route) {
  if (dispose) { try { dispose(); } catch (_) {} dispose = null; }
  if (root) root.scrollTop = 0;
  const [kind, a, b] = String(route).split(':');
  if (kind === 'home') { if (a) { tab = a; sv('livepads.learn.tab', tab); } home(); return; }
  if (kind === 'ex') { startExercise(a, b ? +b : null); return; }
  if (kind === 'course') { dispose = openCourse(host, a, { go }); return; }
  if (kind === 'icourse') { dispose = openICourse(host, a, { go, lessonId: b || null }); return; }
  if (kind === 'guide') { dispose = openGuide(host, a, { go }); return; }
  if (kind === 'tool') { const f = TOOLS[a]; if (f) f(); else goPads(); home(); return; }
  home();
}

function startExercise(id, lvl) {
  const ex = exerciseById(id);
  if (!ex) { home(); return; }
  if (!lvl) { levelPicker(ex); return; }
  dispose = runExercise(host, id, { level: lvl, onDone: (res) => recordResult(res), onBack: () => go('home') });
}
function levelPicker(ex) {
  const st = loadProg();
  host.innerHTML = `<div class="ln-player"><div class="ln-player-top"><button type="button" class="ln-back" data-go="home">← Ejercicios</button><h2>${esc(ex.title)}</h2></div>
    <p class="ln-hint" style="text-align:left">${esc(ex.subtitle)}${ex.listens ? ' · con audífonos se escucha mejor' : ''}</p>
    <div class="ln-grid">${ex.levelNames.map((n, i) => {
      const l = i + 1, open = P.isUnlocked(st, ex.id, l), b = P.best(st, ex.id, l), stars = starsFor(b);
      return `<button type="button" class="ln-card" data-go="ex:${ex.id}:${l}" ${open ? '' : 'disabled style="opacity:.45;cursor:default"'}><span class="ln-hint" style="text-align:left">Nivel ${l}</span><b>${esc(n)}</b><span class="ln-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span><small>${open ? (b ? `Tu mejor: ${b} de ${SESSION_LENGTH}` : 'Sin jugar') : `🔒 Acierta ${UNLOCK_SCORE} de ${SESSION_LENGTH} en el nivel ${l - 1}`}</small></button>`;
    }).join('')}</div></div>`;
}

// ── Inicio (pestañas) ─────────────────────────────────────────────────────
function hero() {
  const st = loadProg(), xp = P.xpOf(st), today = P.todayXp(st), rank = P.rankOf(xp), next = P.nextRank(xp);
  const goal = Math.min(100, (today / P.DAILY_GOAL_XP) * 100);
  const got = P.achievementsOf(st);   // { id: fecha }
  const ach = P.ACHIEVEMENTS.filter((a) => got[a.id]);
  return `<div class="ln-hero">
    <div><h2>Aprender</h2><p>${today >= P.DAILY_GOAL_XP ? '¡Meta del día cumplida! Sigue si quieres.' : `Hoy: ${today} de ${P.DAILY_GOAL_XP} XP. Una sesión de 10 preguntas son unos 5 minutos.`}</p></div>
    <div class="ln-stats">
      <div class="ln-stat"><b>🔥 ${P.streak(st)}</b><small>días seguidos</small></div>
      <div class="ln-stat"><b style="color:${rank.color}">${esc(rank.name)}</b><small>${next ? `${next.minXp - xp} XP para ${esc(next.name)}` : 'rango máximo'}</small></div>
      <div class="ln-stat"><b>${xp}</b><small>XP en total</small></div>
      <div class="ln-stat" title="${esc(ach.map((a) => a.title).join(' · '))}"><b>🏆 ${ach.length}</b><small>de ${P.ACHIEVEMENTS.length} logros</small></div>
    </div>
    <div class="ln-goal"><i style="width:${goal}%"></i></div>
  </div>
  <div class="ln-board-team" data-ref="board"></div>`;
}
async function paintBoard() {
  const el = root && root.querySelector('[data-ref="board"]');
  if (!el) return;
  const r = await xpBoard(P.weekKey(new Date()));
  if (!el.isConnected) return;
  if (!r.ok) { el.innerHTML = r.reason === 'login' ? '<p class="ln-hint" style="text-align:left">Inicia sesión para ver el ranking semanal de tu equipo (el mismo que en GI App).</p>' : ''; return; }
  const top = r.entries.filter((e) => e.weekXp > 0 || e.me).slice(0, 8);
  el.innerHTML = top.length ? `<section class="ln-section"><h3>Equipo esta semana</h3><div class="ln-rank">${top.map((e, i) => `<div class="ln-rank-row${e.me ? ' is-me' : ''}"><b>${i + 1}</b><span>${esc(e.name)}${e.me ? ' (tú)' : ''}</span><small>🔥 ${e.streak}</small><b>${e.weekXp} XP</b></div>`).join('')}</div></section>` : '';
}

function exercisesTab() {
  const st = loadProg();
  const list = role ? EXERCISES.filter((e) => (e.roles || []).includes(role)) : EXERCISES;
  const card = (e) => {
    let lvl = 1; for (let l = 1; l <= e.levels; l++) if (P.isUnlocked(st, e.id, l)) lvl = l;
    const b = P.best(st, e.id, lvl), plays = P.exPlays(st, e.id);
    const g = GROUPS.find((x) => x.id === e.group);
    return `<button type="button" class="ln-card" data-go="ex:${e.id}" style="border-left:3px solid ${g ? g.color : 'var(--accent)'}">${e.isNew ? '<span class="ln-new">Nuevo</span>' : ''}<b>${esc(e.title)}</b><small>${esc(e.subtitle)}</small><span class="ln-meta"><span>Nivel ${lvl} de ${e.levels}</span>${plays ? `<span class="ln-stars">${'★'.repeat(starsFor(b))}${'☆'.repeat(3 - starsFor(b))}</span>` : '<span>sin empezar</span>'}${e.listens ? '<span title="Se escucha">🎧</span>' : ''}</span></button>`;
  };
  return `<div class="ln-chips"><button type="button" class="ln-chip${!role ? ' is-on' : ''}" data-role="">Todos</button>${ROLES.map((r) => `<button type="button" class="ln-chip${role === r ? ' is-on' : ''}" data-role="${esc(r)}">${esc(r)}</button>`).join('')}
      <span style="flex:1"></span><button type="button" class="ln-chip" data-act="latin" title="Cómo se nombran las notas">${getLatinNames() ? 'Do Re Mi' : 'C D E'}</button></div>
    ${GROUPS.map((g) => { const ex = list.filter((e) => e.group === g.id); return ex.length ? `<section class="ln-section"><h3>${esc(g.title)}</h3><p class="ln-sub">${esc(g.subtitle || '')}</p><div class="ln-grid">${ex.map(card).join('')}</div></section>` : ''; }).join('')}`;
}

function coursesTab() {
  const icard = (c) => { const p = icourseProgress(c); return `<button type="button" class="ln-card" data-go="icourse:${c.id}" style="border-left:3px solid ${c.color}"><b>${esc(c.title)}</b><small>${esc(c.subtitle)}</small><div class="ln-bar"><i style="width:${p.t ? (p.n / p.t) * 100 : 0}%"></i></div><span class="ln-meta">${p.n} de ${p.t} lecciones</span></button>`; };
  const card = (c) => { const n = courseProgress(c); return `<button type="button" class="ln-card" data-go="course:${c.id}"><span class="ln-hint" style="text-align:left">${c.kind === 'video' ? '▶ Vídeo' : '📝 Práctica'} · ${esc(c.level || '')}</span><b>${esc(c.title)}</b><small>${esc(c.description)}</small><div class="ln-bar"><i style="width:${(n / c.lessons.length) * 100}%"></i></div><span class="ln-meta">${n} de ${c.lessons.length} lecciones${c.audience ? ` · ${esc(c.audience)}` : ''}</span></button>`; };
  const vids = COURSES.filter((c) => c.kind === 'video' && c.id !== 'v-biblioteca'), texts = COURSES.filter((c) => c.kind === 'text');
  const cats = [...new Set(texts.map((c) => c.category))];
  // Continuar: el primer curso empezado y sin terminar.
  const started = COURSES.find((c) => { const n = courseProgress(c); return n > 0 && n < c.lessons.length; });
  return `${started ? `<section class="ln-section"><h3>Continuar aprendiendo</h3><div class="ln-grid">${card(started)}</div></section>` : ''}
    <section class="ln-section"><h3>Aprende a leer música</h3><p class="ln-sub">Cursos interactivos paso a paso: escuchas, respondes y practicas.</p><div class="ln-grid">${ICOURSES.map(icard).join('')}</div></section>
    <section class="ln-section"><h3>Cursos en vídeo</h3><p class="ln-sub">Lecciones de YouTube seleccionadas, con repaso, reflexión y práctica.</p><div class="ln-grid">${vids.map(card).join('')}</div></section>
    ${cats.map((cat) => `<section class="ln-section"><h3>${esc(cat)} · práctica</h3><div class="ln-grid">${texts.filter((c) => c.category === cat).map(card).join('')}</div></section>`).join('')}`;
}

function resourcesTab() {
  const lib = COURSES.find((c) => c.id === 'v-biblioteca');
  const links = lib ? lib.lessons.map((l) => { const m = l.content.match(/\[enlace:([^|\]]+)\|([^\]]+)\]/); return m ? { title: l.title, url: m[1], label: m[2], desc: l.content.split('\n')[0].replace(/\[enlace:[^\]]+\]/, '').trim() } : null; }).filter(Boolean) : [];
  const chans = channelsFrom(COURSES);
  const tools = [['metro', 'Metrónomo', '🥁'], ['tuner', 'Afinador', '🎚'], ['tone', 'Piano y tono de referencia', '🎹'], ['chords', 'Detectar acordes', '🎼'], ['grooves', 'Caja de ritmos', '🥁'], ['guitar', 'Guitarra y bajo', '🎸']];
  const KIND = { web: 'Artículo', pdf: 'PDF', playlist: 'Lista de YouTube' };
  return `<section class="ln-section"><h3>Guías interactivas</h3><div class="ln-grid">
      <button type="button" class="ln-card" data-go="guide:campo"><b>🎹 Campo armónico</b><small>Los 7 acordes de cada tono y las progresiones más usadas, para escucharlas.</small></button>
      <button type="button" class="ln-card" data-go="guide:checklists"><b>✅ Listas de verificación</b><small>Antes del ensayo, del domingo y del sonido: que no se olvide nada.</small></button>
      <button type="button" class="ln-card" data-go="guide:versiculos"><b>📖 Adoración en la Biblia</b><small>Versículos para el corazón del adorador, con su aplicación.</small></button>
    </div></section>
    <section class="ln-section"><h3>Herramientas</h3><div class="ln-grid">${tools.map(([id, t, ic]) => `<button type="button" class="ln-card" data-go="tool:${id}"><b>${ic} ${esc(t)}</b><small>Se abre en Pads.</small></button>`).join('')}</div></section>
    ${links.length ? `<section class="ln-section"><h3>Libros y guías gratuitas</h3><div class="ln-grid">${links.map((l) => `<button type="button" class="ln-link" data-url="${esc(l.url)}"><span><b>${esc(l.title)}</b><small>${esc(l.desc || l.label)}</small></span></button>`).join('')}</div></section>` : ''}
    ${RES_CATEGORIES.map((cat) => { const items = LIBRARY.filter((x) => x.category === cat); return items.length ? `<section class="ln-section"><h3>${esc(cat)}</h3><div class="ln-grid">${items.map((x) => `<button type="button" class="ln-link" data-url="${esc(x.url)}"><span><b>${esc(x.title)}</b><small>${esc(KIND[x.kind] || '')}${x.author ? ` · ${esc(x.author)}` : ''}</small><small>${esc(x.desc || '')}</small></span></button>`).join('')}</div></section>` : ''; }).join('')}
    ${chans.length ? `<section class="ln-section"><h3>Canales para seguir</h3><div class="ln-chips">${chans.map((c) => `<button type="button" class="ln-chip" data-url="https://www.youtube.com/results?search_query=${encodeURIComponent(c.name)}">▶ ${esc(c.name)}</button>`).join('')}</div></section>` : ''}`;
}

function home() {
  setLatinNames(ld('livepads.learn.latin', true));
  host.innerHTML = `${hero()}
    <div class="ln-tabs" role="tablist">${[['exercises', 'Ejercicios'], ['courses', 'Cursos'], ['resources', 'Recursos']].map(([k, l]) => `<button type="button" role="tab" class="ln-tab${tab === k ? ' is-on' : ''}" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
    <div class="ln-tabbody">${tab === 'courses' ? coursesTab() : tab === 'resources' ? resourcesTab() : exercisesTab()}</div>`;
  paintBoard();
}

function onClick(e) {
  const t = e.target.closest('[data-go], [data-tab], [data-role], [data-url], [data-act]');
  if (!t || !host.contains(t)) return;
  // Las vistas abiertas (curso, ejercicio…) atienden sus propios botones.
  if (dispose && !t.dataset.go) return;
  if (t.dataset.go) { e.preventDefault(); go(t.dataset.go); return; }
  if (t.dataset.tab) { tab = t.dataset.tab; sv('livepads.learn.tab', tab); home(); return; }
  if (t.dataset.role != null) { role = t.dataset.role; sv('livepads.learn.role', role); home(); return; }
  if (t.dataset.url) { e.preventDefault(); open(t.dataset.url); return; }
  if (t.dataset.act === 'latin') { sv('livepads.learn.latin', !getLatinNames()); home(); }
}

/** Monta la pestaña (la primera vez) y la muestra. */
export function mountLearn(el) {
  if (!el) return;
  if (!root) {
    root = el;
    root.innerHTML = '<div class="ln-wrap" data-ref="host"></div>';
    host = root.querySelector('[data-ref="host"]');
    root.addEventListener('click', onClick);
    try { onAuthChange(() => { if (!dispose) home(); }); } catch (_) {}
    home();
  } else if (!dispose) home();
}
export { renderMd };
// Para las pruebas.
export const _learnDebug = () => ({ tab, role, progress: loadProg(), open: !!dispose });
export const _learnGo = (r) => go(r);
