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

// Iconos de cada tema (trazo, como los de la app).
const ic = (p) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const DOC_ICON = ic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>');
const PLAY_ICON = ic('<path d="M8 5v14l11-7z"/>');
const GROUP_ICON = {
  oido: ic('<path d="M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0"/><path d="M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4"/>'),
  acordes: ic('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  melodia: ic('<path d="M3 17c3-6 5-6 8-2s5 4 10-4"/>'),
  ritmo: ic('<ellipse cx="12" cy="9" rx="8" ry="3"/><path d="M4 9v6c0 1.7 3.6 3 8 3s8-1.3 8-3V9"/><path d="M7 3.5l3 3.8M17 3.5l-3 3.8"/>'),
  lectura: ic('<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/><circle cx="9" cy="14" r="2" fill="currentColor"/><path d="M11 14V5"/>'),
  instrumentos: ic('<path d="M19.5 2.5l2 2-3.2 3.2-2-2z"/><path d="M16.3 7.7l-4.2 4.2"/><path d="M11.4 8.9c-1.6-.5-3.6 0-4.9 1.3-.8.8-1 1.8-.8 2.6-1.4.2-2.6.9-3.3 2-1.2 2 0 4.7 2.4 5.7 2 .9 4.3.4 5.3-1.4.4-.7.6-1.5.5-2.3.9.2 1.8 0 2.6-.8 1.3-1.3 1.8-3.3 1.3-4.9"/>'),
  voz: ic('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  sonido: ic('<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>'),
};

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
    const stars = starsFor(b);
    // Fila: icono del tema (su color va ahí, no en un borde), título y, a la derecha, el nivel.
    return `<button type="button" class="ln-ex" data-go="ex:${e.id}" style="--g:${g ? g.color : 'var(--accent)'}">
      <span class="ln-ex-ic">${GROUP_ICON[e.group] || GROUP_ICON.oido}</span>
      <span class="ln-ex-txt"><b>${esc(e.title)}${e.isNew ? ' <em class="ln-ex-new">nuevo</em>' : ''}</b><small>${esc(e.subtitle)}</small></span>
      <span class="ln-ex-lvl" title="${plays ? `Tu mejor en el nivel ${lvl}: ${b} de 10` : 'Sin empezar'}"><span>Nivel ${lvl}<i>/${e.levels}</i></span><span class="ln-ex-steps">${Array.from({ length: e.levels }, (_, i) => `<i class="${i < lvl - 1 ? 'is-done' : i === lvl - 1 && plays ? 'is-now' : ''}"></i>`).join('')}</span>${plays ? `<span class="ln-stars">${'★'.repeat(stars)}<span class="ln-off">${'★'.repeat(3 - stars)}</span></span>` : ''}</span>
    </button>`;
  };
  return `<div class="ln-chips"><button type="button" class="ln-chip${!role ? ' is-on' : ''}" data-role="">Todos</button>${ROLES.map((r) => `<button type="button" class="ln-chip${role === r ? ' is-on' : ''}" data-role="${esc(r)}">${esc(r)}</button>`).join('')}
      <span style="flex:1"></span><button type="button" class="ln-chip" data-act="latin" title="Cómo se nombran las notas">${getLatinNames() ? 'Do Re Mi' : 'C D E'}</button></div>
    ${GROUPS.map((g) => { const ex = list.filter((e) => e.group === g.id); return ex.length ? `<section class="ln-section"><h3>${esc(g.title)}</h3><p class="ln-sub">${esc(g.subtitle || '')}</p><div class="ln-exlist">${ex.map(card).join('')}</div></section>` : ''; }).join('')}`;
}

function coursesTab() {
  const prog = (n, t, unit) => `<span class="ln-ex-lvl"><span>${n}<i>/${t} ${unit}</i></span><span class="ln-bar" style="width:90px"><i style="width:${t ? (n / t) * 100 : 0}%"></i></span></span>`;
  const icard = (c) => { const p = icourseProgress(c); return `<button type="button" class="ln-ex" data-go="icourse:${c.id}" style="--g:${c.color}"><span class="ln-ex-ic">${GROUP_ICON.lectura}</span><span class="ln-ex-txt"><b>${esc(c.title)}</b><small>${esc(c.subtitle)}</small></span>${prog(p.n, p.t, 'lecciones')}</button>`; };
  const VID = ic('<rect x="2" y="5" width="20" height="14" rx="3"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>'), TXT = ic('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>');
  const card = (c) => { const n = courseProgress(c); return `<button type="button" class="ln-ex" data-go="course:${c.id}" style="--g:${c.kind === 'video' ? '#ef4444' : '#22c55e'}"><span class="ln-ex-ic">${c.kind === 'video' ? VID : TXT}</span><span class="ln-ex-txt"><b>${esc(c.title)}</b><small>${esc(c.description)}</small><small class="ln-ex-meta">${c.kind === 'video' ? 'Vídeo' : 'Práctica'}${c.level ? ` · ${esc(c.level)}` : ''}${c.audience ? ` · ${esc(c.audience)}` : ''}</small></span>${prog(n, c.lessons.length, 'lecciones')}</button>`; };
  const vids = COURSES.filter((c) => c.kind === 'video' && c.id !== 'v-biblioteca'), texts = COURSES.filter((c) => c.kind === 'text');
  const cats = [...new Set(texts.map((c) => c.category))];
  // Continuar: el primer curso empezado y sin terminar.
  const started = COURSES.find((c) => { const n = courseProgress(c); return n > 0 && n < c.lessons.length; });
  return `${started ? `<section class="ln-section"><h3>Continuar aprendiendo</h3><div class="ln-exlist">${card(started)}</div></section>` : ''}
    <section class="ln-section"><h3>Aprende a leer música</h3><p class="ln-sub">Cursos interactivos paso a paso: escuchas, respondes y practicas.</p><div class="ln-exlist">${ICOURSES.map(icard).join('')}</div></section>
    <section class="ln-section"><h3>Cursos en vídeo</h3><p class="ln-sub">Lecciones de YouTube seleccionadas, con repaso, reflexión y práctica.</p><div class="ln-exlist">${vids.map(card).join('')}</div></section>
    ${cats.map((cat) => `<section class="ln-section"><h3>${esc(cat)} · práctica</h3><div class="ln-exlist">${texts.filter((c) => c.category === cat).map(card).join('')}</div></section>`).join('')}`;
}

function resourcesTab() {
  const lib = COURSES.find((c) => c.id === 'v-biblioteca');
  const links = lib ? lib.lessons.map((l) => { const m = l.content.match(/\[enlace:([^|\]]+)\|([^\]]+)\]/); return m ? { title: l.title, url: m[1], label: m[2], desc: l.content.split('\n')[0].replace(/\[enlace:[^\]]+\]/, '').trim() } : null; }).filter(Boolean) : [];
  const chans = channelsFrom(COURSES);
  const tools = [['metro', 'Metrónomo', 'ritmo'], ['tuner', 'Afinador', 'oido'], ['tone', 'Piano y tono de referencia', 'acordes'], ['chords', 'Detectar acordes', 'lectura'], ['grooves', 'Caja de ritmos', 'ritmo'], ['guitar', 'Guitarra y bajo', 'instrumentos']];
  const KIND = { web: 'Artículo', pdf: 'PDF', playlist: 'Lista de YouTube' };
  const row = (go, icon, color, title, sub) => `<button type="button" class="ln-ex" data-go="${go}" style="--g:${color}"><span class="ln-ex-ic">${icon}</span><span class="ln-ex-txt"><b>${esc(title)}</b><small>${esc(sub)}</small></span><span class="ln-ex-go" aria-hidden="true">›</span></button>`;
  return `<section class="ln-section"><h3>Guías interactivas</h3><div class="ln-exlist">
      ${row('guide:campo', GROUP_ICON.acordes, '#8b5cf6', 'Campo armónico', 'Los 7 acordes de cada tono y las progresiones más usadas, para escucharlas.')}
      ${row('guide:checklists', ic('<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>'), '#22c55e', 'Listas de verificación', 'Antes del ensayo, del domingo y del sonido: que no se olvide nada.')}
      ${row('guide:versiculos', ic('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>'), '#f59e0b', 'Adoración en la Biblia', 'Versículos para el corazón del adorador, con su aplicación.')}
    </div></section>
    <section class="ln-section"><h3>Herramientas</h3><div class="ln-exlist">${tools.map(([id, t, grp]) => row(`tool:${id}`, GROUP_ICON[grp], 'var(--accent)', t, 'Se abre en Pads.')).join('')}</div></section>
    ${links.length ? `<section class="ln-section"><h3>Libros y guías gratuitas</h3><div class="ln-exlist">${links.map((l) => `<button type="button" class="ln-ex" data-url="${esc(l.url)}" style="--g:#0ea5e9"><span class="ln-ex-ic">${DOC_ICON}</span><span class="ln-ex-txt"><b>${esc(l.title)}</b><small>${esc(l.desc || l.label)}</small></span><span class="ln-ex-go" aria-hidden="true">↗</span></button>`).join('')}</div></section>` : ''}
    ${RES_CATEGORIES.map((cat) => { const items = LIBRARY.filter((x) => x.category === cat); return items.length ? `<section class="ln-section"><h3>${esc(cat)}</h3><div class="ln-exlist">${items.map((x) => `<button type="button" class="ln-ex" data-url="${esc(x.url)}" style="--g:${x.kind === 'playlist' ? '#ef4444' : x.kind === 'pdf' ? '#f59e0b' : '#0ea5e9'}"><span class="ln-ex-ic">${x.kind === 'playlist' ? PLAY_ICON : DOC_ICON}</span><span class="ln-ex-txt"><b>${esc(x.title)}</b><small>${esc(x.desc || '')}</small><span class="ln-ex-meta">${esc(KIND[x.kind] || '')}${x.author ? ` · ${esc(x.author)}` : ''}</span></span><span class="ln-ex-go" aria-hidden="true">↗</span></button>`).join('')}</div></section>` : ''; }).join('')}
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
