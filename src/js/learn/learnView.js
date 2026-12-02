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
  // Panel de progreso (columna izquierda): anillo con la meta del día y las cifras.
  return `<div class="ln-hero ln-panel">
    <div class="ln-me">
      <div class="ln-ring" style="--p:${goal}" role="img" aria-label="Hoy ${today} de ${P.DAILY_GOAL_XP} XP"><span><b>${today}</b><small>de ${P.DAILY_GOAL_XP} XP</small></span></div>
      <div class="ln-me-txt"><h2>Aprender</h2><p>${today >= P.DAILY_GOAL_XP ? '¡Meta del día cumplida! Sigue si quieres.' : 'Una sesión de 10 preguntas son unos 5 minutos.'}</p></div>
    </div>
    <div class="ln-stats">
      <div class="ln-stat"><span class="ln-stat-ic" aria-hidden="true">🔥</span><span><b>${P.streak(st)}</b><small>días seguidos</small></span></div>
      <div class="ln-stat"><span class="ln-stat-ic" aria-hidden="true">🎖️</span><span><b style="color:${rank.color}">${esc(rank.name)}</b><small>${next ? `${next.minXp - xp} XP para ${esc(next.name)}` : 'rango máximo'}</small></span></div>
      <div class="ln-stat"><span class="ln-stat-ic" aria-hidden="true">⭐</span><span><b>${xp}</b><small>XP en total</small></span></div>
      <div class="ln-stat" title="${esc(ach.map((a) => a.title).join(' · '))}"><span class="ln-stat-ic" aria-hidden="true">🏆</span><span><b>${ach.length}</b><small>de ${P.ACHIEVEMENTS.length} logros</small></span></div>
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
  el.innerHTML = top.length ? `<section class="ln-section"><h3>Equipo esta semana</h3><div class="ln-rank">${top.map((e, i) => `<div class="ln-rank-row${e.me ? ' is-me' : ''}"><b>${i + 1}</b><span>${esc(e.name)}${e.me ? ' (tú)' : ''}</span><small>🔥 ${e.streak}</small><b>${e.weekXp} XP</b></div>`).join('')}</div></section>` : '';
}

// ── Fichas de librería (portada + datos + botón), como un catálogo de cursos ──
// La portada se dibuja aquí (degradado del color del tema, icono grande y título):
// no hay imágenes que descargar y funciona sin conexión.
const PALETTE = ['#7c3aed', '#2563eb', '#db2777', '#ea580c', '#0891b2', '#16a34a', '#ca8a04', '#dc2626', '#4f46e5', '#0d9488'];
const hueOf = (id) => PALETTE[[...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % PALETTE.length];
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
  const icard = (c) => { const p = icourseProgress(c); return book({ go: `icourse:${c.id}`, color: c.color, icon: /rítm|ritm/i.test(c.title) ? GROUP_ICON.ritmo : /tablat/i.test(c.title) ? GROUP_ICON.instrumentos : /cifrad|caged/i.test(c.title) ? GROUP_ICON.acordes : GROUP_ICON.lectura, badge: 'Curso interactivo', title: c.title, cat: 'Lectura musical', meta: `${p.t} lecciones`, metaIcon: 'book', desc: c.subtitle, p, done: p.t && p.n >= p.t, cta: p.n ? (p.n >= p.t ? 'Repasar' : 'Continuar') : 'Acceder al curso' }); };
  const card = (c) => { const n = courseProgress(c), t = c.lessons.length; return book({ go: `course:${c.id}`, color: hueOf(c.id), icon: c.kind === 'video' ? VID : TXT, badge: c.kind === 'video' ? 'Curso en vídeo' : 'Práctica', title: c.title, cat: c.category || (c.kind === 'video' ? 'Vídeo' : 'Práctica'), meta: `${t} lecciones${c.level ? ' · ' + c.level : ''}`, metaIcon: 'book', desc: c.description, p: { n, t }, done: t && n >= t, cta: n ? (n >= t ? 'Repasar' : 'Continuar') : 'Acceder al curso' }); };
  const vids = COURSES.filter((c) => c.kind === 'video' && c.id !== 'v-biblioteca'), texts = COURSES.filter((c) => c.kind === 'text');
  const cats = [...new Set(texts.map((c) => c.category))];
  const started = COURSES.filter((c) => { const n = courseProgress(c); return n > 0 && n < c.lessons.length; });
  return `${shelf('Continuar aprendiendo', '', started.map(card))}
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
    ${chans.length ? `<section class="ln-section"><h3>Canales para seguir</h3><div class="ln-chips">${chans.map((c) => `<button type="button" class="ln-chip" data-url="https://www.youtube.com/results?search_query=${encodeURIComponent(c.name)}">▶ ${esc(c.name)}</button>`).join('')}</div></section>` : ''}`;
}

function home() {
  setLatinNames(ld('livepads.learn.latin', true));
  // Pantalla completa: progreso y equipo a la izquierda; pestañas y contenido a la derecha.
  host.innerHTML = `<div class="ln-home">
    <aside class="ln-side">${hero()}</aside>
    <div class="ln-main">
      <div class="ln-tabs" role="tablist">${[['exercises', 'Ejercicios'], ['courses', 'Cursos'], ['resources', 'Recursos']].map(([k, l]) => `<button type="button" role="tab" class="ln-tab${tab === k ? ' is-on' : ''}" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
      <div class="ln-tabbody">${tab === 'courses' ? coursesTab() : tab === 'resources' ? resourcesTab() : exercisesTab()}</div>
    </div>
  </div>`;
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
