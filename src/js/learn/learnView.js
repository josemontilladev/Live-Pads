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
import { ic, DOC_ICON, PLAY_ICON, GROUP_ICON, UI_ICON, hueOf, icourseIcon, heroHtml, setBackOverride } from './learnUi.js';
import { PATHS, TOPICS, COURSE_TOPICS } from './data/paths.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ld = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
const open = (url) => { try { window.electronAPI?.openExternal ? window.electronAPI.openExternal(url) : window.open(url, '_blank'); } catch (_) {} };

// Iconos de cada tema (trazo, como los de la app).
let root = null, host = null, dispose = null;
let tab = ld('livepads.learn.tab', 'paths');
let topic = ld('livepads.learn.topic', '');
let pathReturn = null;   // 'path:<id>' si el paso abierto viene de una ruta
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
  let [kind, a, b] = String(route).split(':');
  // Volver desde un paso de una ruta: a la ruta, no al inicio.
  if (kind === 'home' && pathReturn) { [kind, a] = pathReturn.split(':'); }
  if (kind === 'home' || kind === 'path') { pathReturn = null; setBackOverride(null); }
  if (kind === 'guide') { const s = new Set(ld(GUIDE_SEEN, [])); s.add(a); sv(GUIDE_SEEN, [...s]); }
  if (kind === 'path') { pathPage(a); return; }
  if (kind === 'home') { if (a) { tab = a; sv('livepads.learn.tab', tab); } home(); return; }
  if (kind === 'ex') { startExercise(a, b ? +b : null); return; }
  if (kind === 'course') { dispose = openCourse(host, a, { go }); return; }
  if (kind === 'icourse') { dispose = openICourse(host, a, { go, lessonId: b || null }); return; }
  if (kind === 'guide') { dispose = openGuide(host, a, { go }); return; }
  if (kind === 'tool') { const f = TOOLS[a]; if (f) f(); else goPads(); home(); return; }
  home();
}

// ── Rutas de aprendizaje ──────────────────────────────────────────────────
const GUIDE_SEEN = 'livepads.learn.guides.seen';
const GUIDE_NAMES = { campo: 'Campo armónico', checklists: 'Listas de verificación', versiculos: 'Adoración en la Biblia' };
const pathIcon = (p) => GROUP_ICON[p.icon] || UI_ICON[p.icon] || UI_ICON.route;
/** Un paso de una ruta: título, tipo, detalle y si está hecho. */
function stepInfo(route, st) {
  const [k, id] = route.split(':');
  if (k === 'course') { const c = COURSES.find((x) => x.id === id); if (!c) return null; const n = courseProgress(c), t = c.lessons.length; return { route, title: c.title, kind: c.kind === 'video' ? 'Curso en vídeo' : 'Curso', detail: `${n} de ${t} lecciones`, done: n >= t, icon: c.kind === 'video' ? UI_ICON.youtube : UI_ICON.book }; }
  if (k === 'icourse') { const c = ICOURSES.find((x) => x.id === id); if (!c) return null; const p = icourseProgress(c); return { route, title: c.title, kind: 'Curso interactivo', detail: `${p.n} de ${p.t} lecciones`, done: p.t > 0 && p.n >= p.t, icon: icourseIcon(c) }; }
  if (k === 'ex') { const e = exerciseById(id); if (!e) return null; const b = P.best(st, id, 1); return { route, title: e.title, kind: 'Ejercicio', detail: b >= UNLOCK_SCORE ? `Nivel 1 superado · ${e.levels} niveles` : `Supera el nivel 1 (${UNLOCK_SCORE} de ${SESSION_LENGTH})`, done: b >= UNLOCK_SCORE, icon: GROUP_ICON[e.group] || GROUP_ICON.oido }; }
  if (k === 'guide') { const seen = new Set(ld(GUIDE_SEEN, [])); return { route, title: GUIDE_NAMES[id] || id, kind: 'Guía', detail: seen.has(id) ? 'Abierta' : 'Ábrela y repásala', done: seen.has(id), icon: UI_ICON.book }; }
  return null;
}
function pathSteps(p, st = loadProg()) { return p.stages.map((s) => ({ ...s, items: s.steps.map((r) => stepInfo(r, st)).filter(Boolean) })); }
function pathProgress(p, st) { const all = pathSteps(p, st).flatMap((s) => s.items); return { n: all.filter((x) => x.done).length, t: all.length, next: all.find((x) => !x.done) || null }; }
function pathPage(id) {
  const p = PATHS.find((x) => x.id === id);
  if (!p) { home(); return; }
  const st = loadProg(), stages = pathSteps(p, st), pr = pathProgress(p, st);
  let n = 0;
  host.innerHTML = `<div class="ln-detail">${heroHtml({
      color: p.color, icon: pathIcon(p), badge: 'Ruta de aprendizaje', title: p.title, sub: p.sub,
      chips: [{ icon: UI_ICON.route, text: `${pr.t} pasos` }, { icon: UI_ICON.layers, text: `${p.stages.length} etapas` }],
      back: { label: 'Rutas', attrs: 'data-go="home:paths"' },
      cta: pr.next ? { label: pr.n ? `Continuar: ${pr.next.title}` : 'Empezar la ruta', attrs: `data-go="${esc(pr.next.route)}" data-from="path:${esc(p.id)}"` } : null,
      progress: { n: pr.n, t: pr.t, label: pr.n >= pr.t ? '¡Ruta completada!' : `${pr.n} de ${pr.t} pasos hechos` },
    })}
    <div class="ln-units ln-path" style="--c:${p.color}">${stages.map((s, si) => `<section class="ln-unit"><header><span class="ln-unit-n">Etapa ${si + 1}</span><h3>${esc(s.title)}</h3><p>${esc(s.desc)}</p></header><ol class="ln-unit-list">${s.items.map((x) => { n++; const next = pr.next && pr.next.route === x.route; return `<li><button type="button" class="ln-lrow${x.done ? ' is-done' : ''}${next ? ' is-next' : ''}" data-go="${esc(x.route)}" data-from="path:${esc(p.id)}"><span class="ln-lrow-n">${x.done ? UI_ICON.check : n}</span><span class="ln-lrow-t"><b>${esc(x.title)}</b><small><span class="ln-lrow-kind">${x.icon}${esc(x.kind)}</span> · ${esc(x.detail)}${next ? ' · el siguiente' : ''}</small></span><span class="ln-lrow-go" aria-hidden="true">›</span></button></li>`; }).join('')}</ol></section>`).join('')}</div>
  </div>`;
  const sc = host.closest('#workspace-learn'); if (sc) sc.scrollTop = 0;
}
function pathsTab() {
  const st = loadProg();
  const card = (p) => { const pr = pathProgress(p, st); return book({ go: `path:${p.id}`, color: p.color, icon: pathIcon(p), badge: 'Ruta', title: p.title, cat: `${p.stages.length} etapas`, meta: `${pr.t} pasos`, metaIcon: 'level', desc: p.sub, p: { n: pr.n, t: pr.t }, done: pr.n >= pr.t, cta: pr.n ? (pr.n >= pr.t ? 'Repasar' : 'Continuar') : 'Empezar la ruta' }); };
  const started = PATHS.filter((p) => { const pr = pathProgress(p, st); return pr.n > 0 && pr.n < pr.t; });
  return `${shelf('Tus rutas en curso', '', started.map(card))}
    ${shelf('Elige tu ruta', 'Cursos, ejercicios y guías en orden, pensados para tu lugar en el equipo. Avanzas a tu ritmo y cada paso se marca solo.', PATHS.map(card))}`;
}

function startExercise(id, lvl) {
  const ex = exerciseById(id);
  if (!ex) { home(); return; }
  if (!lvl) { levelPicker(ex); return; }
  dispose = runExercise(host, id, { level: lvl, onDone: (res) => recordResult(res), onBack: () => go('home') });
}
function levelPicker(ex) {
  const st = loadProg();
  const g = GROUPS.find((x) => x.id === ex.group);
  const color = g ? g.color : 'var(--accent)';
  let cur = 1; for (let l = 1; l <= ex.levels; l++) if (P.isUnlocked(st, ex.id, l)) cur = l;
  const bests = ex.levelNames.map((_, i) => P.best(st, ex.id, i + 1));
  const played = P.exPlays(st, ex.id);
  const passed = bests.filter((b) => b >= UNLOCK_SCORE).length;
  host.innerHTML = `<div class="ln-detail">${heroHtml({
      color, icon: GROUP_ICON[ex.group] || GROUP_ICON.oido, badge: 'Ejercicio · ' + (g ? g.title : ''), title: ex.title,
      sub: ex.subtitle + (ex.listens ? ' · con audífonos se escucha mejor' : ''),
      chips: [{ icon: UI_ICON.levels, text: `${ex.levels} niveles` }, { icon: UI_ICON.clock, text: `${SESSION_LENGTH} preguntas · ~5 min` }, ...(ex.listens ? [{ icon: UI_ICON.headphones, text: 'Con audífonos' }] : []), ...(played ? [{ icon: UI_ICON.trophy, text: `Tu mejor: ${Math.max(...bests)} de ${SESSION_LENGTH}` }] : [])],
      back: { label: 'Ejercicios', attrs: 'data-go="home"' },
      cta: { label: played ? `Seguir con el nivel ${cur}` : 'Empezar nivel 1', attrs: `data-go="ex:${ex.id}:${cur}"` },
      progress: { n: passed, t: ex.levels, label: `${passed} de ${ex.levels} niveles superados` },
    })}
    <section class="ln-section"><h3>Niveles</h3><p class="ln-sub">Acierta ${UNLOCK_SCORE} de ${SESSION_LENGTH} para abrir el siguiente.</p>
      <div class="ln-levels" style="--c:${color}">${ex.levelNames.map((n, i) => {
        const l = i + 1, open = P.isUnlocked(st, ex.id, l), b = bests[i], stars = starsFor(b), done = b >= UNLOCK_SCORE;
        return `<button type="button" class="ln-level${open ? '' : ' is-locked'}${done ? ' is-done' : ''}${l === cur && open ? ' is-now' : ''}" data-go="ex:${ex.id}:${l}" ${open ? '' : 'disabled'}>
          <span class="ln-level-n">${open ? (done ? UI_ICON.check : l) : UI_ICON.lock}</span>
          <span class="ln-level-txt"><small>Nivel ${l}</small><b>${esc(n)}</b></span>
          <span class="ln-level-stars">${'★'.repeat(stars)}<i>${'★'.repeat(3 - stars)}</i></span>
          <span class="ln-level-st">${open ? (b ? `Tu mejor: ${b} de ${SESSION_LENGTH}` : 'Sin jugar') : `Acierta ${UNLOCK_SCORE} de ${SESSION_LENGTH} en el nivel ${l - 1}`}</span>
        </button>`;
      }).join('')}</div></section></div>`;
  const sc = host.closest('#workspace-learn'); if (sc) sc.scrollTop = 0;
}

// ── Inicio (pestañas) ─────────────────────────────────────────────────────
function hero() {
  const st = loadProg(), xp = P.xpOf(st), today = P.todayXp(st), rank = P.rankOf(xp), next = P.nextRank(xp);
  const goal = Math.min(100, (today / P.DAILY_GOAL_XP) * 100);
  const got = P.achievementsOf(st);   // { id: fecha }
  const ach = P.ACHIEVEMENTS.filter((a) => got[a.id]);
  // Panel de progreso (columna izquierda): anillo con la meta del día y las cifras.
  return `<div class="ln-hero ln-panel">
    <div class="ln-me">
      <div class="ln-ring" style="--p:${goal}" role="img" aria-label="Hoy ${today} de ${P.DAILY_GOAL_XP} XP"><span><b>${today}</b><small>de ${P.DAILY_GOAL_XP} XP</small></span></div>
      <div class="ln-me-txt"><h2>Aprender</h2><p>${today >= P.DAILY_GOAL_XP ? '¡Meta del día cumplida! Sigue si quieres.' : 'Una sesión de 10 preguntas son unos 5 minutos.'}</p></div>
    </div>
    <div class="ln-stats">
      <div class="ln-stat"><span class="ln-stat-ic" style="--ic:#f97316" aria-hidden="true">${SI.flame}</span><span><b>${P.streak(st)}</b><small>días seguidos</small></span></div>
      <div class="ln-stat"><span class="ln-stat-ic" style="--ic:${rank.color}" aria-hidden="true">${SI.medal}</span><span><b style="color:${rank.color}">${esc(rank.name)}</b><small>${next ? `${next.minXp - xp} XP para ${esc(next.name)}` : 'rango máximo'}</small></span></div>
      <div class="ln-stat"><span class="ln-stat-ic" style="--ic:#eab308" aria-hidden="true">${SI.star}</span><span><b>${xp}</b><small>XP en total</small></span></div>
      <div class="ln-stat" title="${esc(ach.map((a) => a.title).join(' · '))}"><span class="ln-stat-ic" style="--ic:#f59e0b" aria-hidden="true">${SI.trophy}</span><span><b>${ach.length}</b><small>de ${P.ACHIEVEMENTS.length} logros</small></span></div>
    </div>
    <div class="ln-goal" aria-hidden="true"><i style="width:${goal}%"></i></div>
  </div>
  <div class="ln-board-team ln-panel" data-ref="board"></div>`;
}
async function paintBoard() {
  const el = root && root.querySelector('[data-ref="board"]');
  if (!el) return;
  const r = await xpBoard(P.weekKey(new Date()));
  if (!el.isConnected) return;
  if (!r.ok) { el.innerHTML = r.reason === 'login' ? '<section class="ln-section"><h3>Equipo esta semana</h3><p class="ln-hint" style="text-align:left;margin:0">Inicia sesión para ver el ranking semanal de tu equipo (el mismo que en GI App).</p></section>' : ''; el.hidden = !el.innerHTML; return; }
  const top = r.entries.filter((e) => e.weekXp > 0 || e.me).slice(0, 8);
  el.hidden = !top.length;
  el.innerHTML = top.length ? `<section class="ln-section"><h3>Equipo esta semana</h3><div class="ln-rank">${top.map((e, i) => `<div class="ln-rank-row${e.me ? ' is-me' : ''}"><b>${i + 1}</b><span>${esc(e.name)}${e.me ? ' (tú)' : ''}</span><small class="ln-rank-streak">${SI.flame}${e.streak}</small><b>${e.weekXp} XP</b></div>`).join('')}</div></section>` : '';
}

// Iconos de línea para las cifras (en vez de emojis).
const SI = {
  flame: ic('<path d="M12 22c4.4 0 7-2.9 7-6.9 0-4.1-3-6.6-4.5-9.1-.5 2.3-1.7 3.6-3 4.3C11.6 7.6 10.6 4.6 8 2c.3 3.6-3 6.3-3 10.6C5 18.6 7.6 22 12 22z"/><path d="M12 22c-1.7 0-3-1.3-3-3.2 0-1.8 1.4-2.8 2.2-4.3.7 1.4 3.8 2.3 3.8 4.4 0 1.8-1.3 3.1-3 3.1z"/>'),
  medal: ic('<circle cx="12" cy="14" r="6"/><path d="M8.5 9 6 2h4l2 5M15.5 9 18 2h-4l-2 5"/><path d="m12 11 1 2h2l-1.6 1.3.6 2.2-2-1.3-2 1.3.6-2.2L9 13h2z"/>'),
  star: ic('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
  trophy: ic('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>'),
};
// ── Fichas de librería (portada + datos + botón), como un catálogo de cursos ──
// La portada se dibuja aquí (degradado del color del tema, icono grande y título):
// no hay imágenes que descargar y funciona sin conexión.
const MI = {
  clock: ic('<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>'),
  book: ic('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/>'),
  level: ic('<path d="M4 20V14M10 20V9M16 20V4"/>'),
  open: ic('<path d="M7 17 17 7M8 7h9v9"/>'),
};
function book(o) {
  const attr = o.go ? `data-go="${esc(o.go)}"` : `data-url="${esc(o.url)}"`;
  const pct = o.p && o.p.t ? Math.round((o.p.n / o.p.t) * 100) : 0;
  return `<button type="button" class="ln-book${o.done ? ' is-done' : ''}" ${attr} style="--c:${o.color}">
    <span class="ln-cover" aria-hidden="true"><span class="ln-cover-txt"><em>${esc(o.badge)}</em><b>${esc(o.cover || o.title)}</b></span><span class="ln-cover-ic">${o.icon}</span></span>
    <span class="ln-book-title">${esc(o.title)}${o.isNew ? ' <em class="ln-ex-new">nuevo</em>' : ''}</span>
    <span class="ln-book-meta"><span class="ln-book-cat">${esc(o.cat)}</span>${o.meta ? `<span class="ln-book-time">${MI[o.metaIcon || 'clock']}${esc(o.meta)}</span>` : ''}</span>
    ${o.desc ? `<span class="ln-book-desc">${esc(o.desc)}</span>` : ''}
    ${o.p ? `<span class="ln-book-prog" title="${pct} %"><i style="width:${pct}%"></i></span>` : ''}
    <span class="ln-book-cta">${esc(o.cta || 'Acceder')}${o.url ? MI.open : ''}</span>
  </button>`;
}
const shelf = (title, sub, cards) => cards.length ? `<section class="ln-section"><h3>${esc(title)}</h3>${sub ? `<p class="ln-sub">${esc(sub)}</p>` : ''}<div class="ln-shelf">${cards.join('')}</div></section>` : '';

function exercisesTab() {
  const st = loadProg();
  const list = role ? EXERCISES.filter((e) => (e.roles || []).includes(role)) : EXERCISES;
  const card = (e) => {
    let lvl = 1; for (let l = 1; l <= e.levels; l++) if (P.isUnlocked(st, e.id, l)) lvl = l;
    const b = P.best(st, e.id, lvl), plays = P.exPlays(st, e.id);
    const g = GROUPS.find((x) => x.id === e.group);
    const stars = starsFor(b);
    return book({
      go: `ex:${e.id}`, color: g ? g.color : 'var(--accent)', icon: GROUP_ICON[e.group] || GROUP_ICON.oido,
      badge: e.isNew ? 'Nuevo' : 'Ejercicio', title: e.title, isNew: e.isNew, cat: g ? g.title : 'Ejercicio',
      meta: `Nivel ${lvl} de ${e.levels}${plays ? ' · ' + '★'.repeat(stars) + '☆'.repeat(3 - stars) : ''}`, metaIcon: 'level',
      desc: e.subtitle, p: { n: lvl - 1 + (plays && b >= 8 ? 1 : 0), t: e.levels }, cta: plays ? 'Continuar' : 'Practicar',
    });
  };
  return `<div class="ln-chips"><button type="button" class="ln-chip${!role ? ' is-on' : ''}" data-role="">Todos</button>${ROLES.map((r) => `<button type="button" class="ln-chip${role === r ? ' is-on' : ''}" data-role="${esc(r)}">${esc(r)}</button>`).join('')}
      <span style="flex:1"></span><button type="button" class="ln-chip" data-act="latin" title="Cómo se nombran las notas">${getLatinNames() ? 'Do Re Mi' : 'C D E'}</button></div>
    ${GROUPS.map((g) => shelf(g.title, g.subtitle || '', list.filter((e) => e.group === g.id).map(card))).join('')}`;
}

function coursesTab() {
  const VID = ic('<rect x="2" y="5" width="20" height="14" rx="3"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>'), TXT = ic('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>');
  const icard = (c) => { const p = icourseProgress(c); return book({ go: `icourse:${c.id}`, color: c.color, icon: icourseIcon(c), badge: 'Curso interactivo', title: c.title, cat: 'Lectura musical', meta: `${p.t} lecciones`, metaIcon: 'book', desc: c.subtitle, p, done: p.t && p.n >= p.t, cta: p.n ? (p.n >= p.t ? 'Repasar' : 'Continuar') : 'Acceder al curso' }); };
  const card = (c) => { const n = courseProgress(c), t = c.lessons.length; return book({ go: `course:${c.id}`, color: hueOf(c.id), icon: c.kind === 'video' ? VID : TXT, badge: c.kind === 'video' ? 'Curso en vídeo' : 'Práctica', title: c.title, cat: c.category || (c.kind === 'video' ? 'Vídeo' : 'Práctica'), meta: `${t} lecciones${c.level ? ' · ' + c.level : ''}`, metaIcon: 'book', desc: c.description, p: { n, t }, done: t && n >= t, cta: n ? (n >= t ? 'Repasar' : 'Continuar') : 'Acceder al curso' }); };
  const vids = COURSES.filter((c) => c.kind === 'video' && c.id !== 'v-biblioteca'), texts = COURSES.filter((c) => c.kind === 'text');
  const cats = [...new Set(texts.map((c) => c.category))];
  const started = COURSES.filter((c) => { const n = courseProgress(c); return n > 0 && n < c.lessons.length; });
  const chips = `<div class="ln-chips"><button type="button" class="ln-chip${!topic ? ' is-on' : ''}" data-topic="">Todos</button>${TOPICS.map((t) => `<button type="button" class="ln-chip${topic === t ? ' is-on' : ''}" data-topic="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
  if (topic) {
    const has = (id) => (COURSE_TOPICS[id] || []).includes(topic);
    const paths = PATHS.filter((p) => p.stages.some((s) => s.steps.some((r) => { const [k, id] = r.split(':'); return (k === 'course' || k === 'icourse') && has(id); })));
    return `${chips}
      ${shelf(`Cursos de ${topic}`, '', [...ICOURSES.filter((c) => has(c.id)).map(icard), ...COURSES.filter((c) => c.id !== 'v-biblioteca' && has(c.id)).map(card)])}
      ${shelf('Rutas con estos cursos', '', paths.map((p) => book({ go: `path:${p.id}`, color: p.color, icon: pathIcon(p), badge: 'Ruta', title: p.title, cat: 'Ruta de aprendizaje', desc: p.sub, cta: 'Ver la ruta' })))}`;
  }
  return `${chips}
    ${shelf('Continuar aprendiendo', '', started.map(card))}
    ${shelf('Aprende a leer música', 'Cursos interactivos paso a paso: escuchas, respondes y practicas.', ICOURSES.map(icard))}
    ${shelf('Cursos en vídeo', 'Lecciones de YouTube seleccionadas, con repaso, reflexión y práctica.', vids.map(card))}
    ${cats.map((cat) => shelf(`${cat} · práctica`, '', texts.filter((c) => c.category === cat).map(card))).join('')}`;
}

function resourcesTab() {
  const lib = COURSES.find((c) => c.id === 'v-biblioteca');
  const links = lib ? lib.lessons.map((l) => { const m = l.content.match(/\[enlace:([^|\]]+)\|([^\]]+)\]/); return m ? { title: l.title, url: m[1], label: m[2], desc: l.content.split('\n')[0].replace(/\[enlace:[^\]]+\]/, '').trim() } : null; }).filter(Boolean) : [];
  const chans = channelsFrom(COURSES);
  const tools = [['metro', 'Metrónomo', 'ritmo', 'Tempo y compás para ensayar'], ['tuner', 'Afinador', 'oido', 'Afina antes de cada canción'], ['tone', 'Piano y tono de referencia', 'acordes', 'La nota para empezar a cantar'], ['chords', 'Detectar acordes', 'lectura', 'Saca los acordes de una grabación'], ['grooves', 'Caja de ritmos', 'ritmo', 'Ritmos para ensayar sin batería'], ['guitar', 'Guitarra y bajo', 'instrumentos', 'Acordes, rasgueo y bajo de la canción']];
  const KIND = { web: 'Artículo', pdf: 'PDF', playlist: 'Lista de YouTube' };
  const CHECK = ic('<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>');
  const BIBLE = ic('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>');
  const guides = [
    book({ go: 'guide:campo', color: '#7c3aed', icon: GROUP_ICON.acordes, badge: 'Guía interactiva', title: 'Campo armónico', cat: 'Armonía', meta: 'Para escuchar', metaIcon: 'book', desc: 'Los 7 acordes de cada tono y las progresiones más usadas, para escucharlas.', cta: 'Abrir guía' }),
    book({ go: 'guide:checklists', color: '#16a34a', icon: CHECK, badge: 'Guía interactiva', title: 'Listas de verificación', cat: 'Organización', meta: 'Ensayo y domingo', metaIcon: 'book', desc: 'Antes del ensayo, del domingo y del sonido: que no se olvide nada.', cta: 'Abrir guía' }),
    book({ go: 'guide:versiculos', color: '#ca8a04', icon: BIBLE, badge: 'Guía interactiva', title: 'Adoración en la Biblia', cat: 'Devocional', meta: 'Versículos', metaIcon: 'book', desc: 'Versículos para el corazón del adorador, con su aplicación.', cta: 'Abrir guía' }),
  ];
  const toolCards = tools.map(([id, t, grp, d]) => book({ go: `tool:${id}`, color: hueOf(id), icon: GROUP_ICON[grp], badge: 'Herramienta', title: t, cat: 'Se abre en Pads', desc: d, cta: 'Abrir' }));
  const linkCards = links.map((l) => book({ url: l.url, color: '#0891b2', icon: DOC_ICON, badge: 'Gratis', title: l.title, cat: 'Libro o guía', desc: l.desc || l.label, cta: 'Abrir' }));
  return `${shelf('Guías interactivas', '', guides)}
    ${shelf('Herramientas', '', toolCards)}
    ${shelf('Libros y guías gratuitas', '', linkCards)}
    ${RES_CATEGORIES.map((cat) => shelf(cat, '', LIBRARY.filter((x) => x.category === cat).map((x) => book({ url: x.url, color: x.kind === 'playlist' ? '#dc2626' : x.kind === 'pdf' ? '#ea580c' : hueOf(x.title), icon: x.kind === 'playlist' ? PLAY_ICON : DOC_ICON, badge: KIND[x.kind] || 'Recurso', title: x.title, cat: KIND[x.kind] || 'Recurso', meta: x.author || '', metaIcon: 'book', desc: x.desc || '', cta: 'Abrir' })))).join('')}
    ${chans.length ? `<section class="ln-section"><h3>Canales para seguir</h3><div class="ln-chips">${chans.map((c) => `<button type="button" class="ln-chip" data-url="https://www.youtube.com/results?search_query=${encodeURIComponent(c.name)}">${UI_ICON.youtube}${esc(c.name)}</button>`).join('')}</div></section>` : ''}`;
}

function home() {
  setLatinNames(ld('livepads.learn.latin', true));
  // Pantalla completa: progreso y equipo a la izquierda; pestañas y contenido a la derecha.
  host.innerHTML = `<div class="ln-home">
    <aside class="ln-side">${hero()}</aside>
    <div class="ln-main">
      <div class="ln-tabs" role="tablist">${[['paths', 'Rutas'], ['exercises', 'Ejercicios'], ['courses', 'Cursos'], ['resources', 'Recursos']].map(([k, l]) => `<button type="button" role="tab" class="ln-tab${tab === k ? ' is-on' : ''}" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
      <div class="ln-tabbody">${tab === 'paths' ? pathsTab() : tab === 'courses' ? coursesTab() : tab === 'resources' ? resourcesTab() : exercisesTab()}</div>
    </div>
  </div>`;
  paintBoard();
}

function onClick(e) {
  const t = e.target.closest('[data-go], [data-tab], [data-role], [data-topic], [data-url], [data-act]');
  if (!t || !host.contains(t)) return;
  // Las vistas abiertas (curso, ejercicio…) atienden sus propios botones.
  if (dispose && !t.dataset.go) return;
  if (t.dataset.go) {
    e.preventDefault();
    const from = t.dataset.from;
    // Al entrar a un paso desde una ruta, «volver» regresa a la ruta (go() limpia esto al ir a home o a otra ruta).
    if (from) { pathReturn = from; const p = PATHS.find((x) => 'path:' + x.id === from); setBackOverride(p?.title || 'Ruta', p?.color); }
    go(t.dataset.go);
    return;
  }
  if (t.dataset.topic != null) { topic = t.dataset.topic; sv('livepads.learn.topic', topic); home(); return; }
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
export const _learnDebug = () => ({ tab, role, topic, pathReturn, progress: loadProg(), open: !!dispose });
export const _learnGo = (r) => go(r);
