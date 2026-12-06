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
let tab = ld('livepads.learn.tab', 'today');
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
  if (kind === 'path') { sv(MY_PATH, a); pathPage(a); return; }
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
// Organización (dic. 2026): «Para ti» de entrada (tu nivel, tu ruta, la práctica
// de hoy), y listas compactas en dos columnas en vez de fichas grandes, con el
// progreso en cada fila. Subir de nivel: XP → «Nivel de músico» con su barra.
const MY_PATH = 'livepads.learn.path';

function exState(st, e) {
  let cur = 1; for (let l = 1; l <= e.levels; l++) if (P.isUnlocked(st, e.id, l)) cur = l;
  const passed = Array.from({ length: e.levels }, (_, i) => P.best(st, e.id, i + 1) >= UNLOCK_SCORE).filter(Boolean).length;
  return { cur, passed, plays: P.exPlays(st, e.id), best: P.best(st, e.id, cur), mastered: passed >= e.levels };
}
const pips = (passed, total, cur) => `<span class="ln-pips" title="${passed} de ${total} niveles superados">${Array.from({ length: total }, (_, i) => `<i class="${i < passed ? 'is-done' : i === cur - 1 ? 'is-now' : ''}"></i>`).join('')}</span>`;
const mini = (n, t) => `<span class="ln-mini" title="${n} de ${t}"><span><i style="width:${t ? Math.round((n / t) * 100) : 0}%"></i></span><small>${n}/${t}</small></span>`;
const GO_ARROW = '<span class="ln-row-go" aria-hidden="true">›</span>';
const OUT_ARROW = ic('<path d="M7 17 17 7M8 7h9v9"/>');

/** Fila compacta: icono de color, título y detalle, y a la derecha su progreso. */
function row(o) {
  const attr = o.go ? `data-go="${esc(o.go)}"${o.from ? ` data-from="${esc(o.from)}"` : ''}` : `data-url="${esc(o.url)}"`;
  return `<button type="button" class="ln-row${o.done ? ' is-done' : ''}" ${attr} style="--c:${o.color || 'var(--accent)'}">
    <span class="ln-row-ic" aria-hidden="true">${o.done ? UI_ICON.check : o.icon}</span>
    <span class="ln-row-t"><b>${esc(o.title)}${o.isNew ? ' <em class="ln-new">nuevo</em>' : ''}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>
    <span class="ln-row-r">${o.right || ''}${o.url ? `<span class="ln-row-go" aria-hidden="true">${OUT_ARROW}</span>` : GO_ARROW}</span>
  </button>`;
}
const rows = (title, sub, items, extra = '') => items.length ? `<section class="ln-section"><div class="ln-sec-h"><h3>${esc(title)}</h3>${extra}</div>${sub ? `<p class="ln-sub">${esc(sub)}</p>` : ''}<div class="ln-rows">${items.join('')}</div></section>` : '';

function exRow(e, st, opts = {}) {
  const g = GROUPS.find((x) => x.id === e.group);
  const s = exState(st, e);
  const lvlName = e.levelNames[s.cur - 1] || '';
  return row({
    go: opts.direct ? `ex:${e.id}:${s.cur}` : `ex:${e.id}`, from: opts.from, color: g ? g.color : 'var(--accent)', icon: GROUP_ICON[e.group] || GROUP_ICON.oido,
    title: e.title, isNew: e.isNew && !s.plays, done: s.mastered,
    sub: opts.why ? `${opts.why} · nivel ${s.cur}: ${lvlName}` : (s.plays ? `Nivel ${s.cur}: ${lvlName}` : e.subtitle),
    right: pips(s.passed, e.levels, s.cur),
  });
}

/** La ruta que sigue la persona: la elegida o, si no, la que más avanzó. */
function myPath(st) {
  const id = ld(MY_PATH, '');
  const p = PATHS.find((x) => x.id === id);
  if (p) return p;
  let best = null, bn = 0;
  for (const x of PATHS) { const pr = pathProgress(x, st); if (pr.n > bn) { best = x; bn = pr.n; } }
  return best;
}

/** Hasta 3 ejercicios para hoy: lo último que practicó, lo que pide su ruta y algo nuevo. */
function suggestions(st, path) {
  const out = [], seen = new Set();
  const add = (e, why) => { if (e && !seen.has(e.id) && !exState(st, e).mastered) { seen.add(e.id); out.push({ e, why }); } };
  if (st.last && st.last.ex) add(exerciseById(st.last.ex), 'Sigue donde lo dejaste');
  if (path) for (const s of pathSteps(path, st)) for (const x of s.items) if (!x.done && x.route.startsWith('ex:')) add(exerciseById(x.route.slice(3)), 'De tu ruta');
  const played = EXERCISES.filter((e) => exState(st, e).plays).sort((a, b) => exState(st, b).plays - exState(st, a).plays);
  for (const e of played) add(e, 'Te falta superar este nivel');
  const roleOf = path && { cantante: 'Voz', guitarrista: 'Guitarra', bajista: 'Bajo', baterista: 'Batería', tecladista: 'Teclado', lider: 'Director/a', sonido: 'Sonido' }[path.id];
  for (const e of EXERCISES) if (!exState(st, e).plays && (!roleOf || (e.roles || []).includes(roleOf))) add(e, 'Para empezar');
  for (const e of EXERCISES) add(e, 'Para empezar');
  return out.slice(0, 3);
}

function todayTab() {
  const st = loadProg(), path = myPath(st), sug = suggestions(st, path);
  const today = P.todayXp(st), left = Math.max(0, P.DAILY_GOAL_XP - today);
  let html = '';
  // Tu ruta: dónde vas y el paso siguiente, en grande.
  if (path) {
    const pr = pathProgress(path, st), stages = pathSteps(path, st);
    const si = stages.findIndex((s) => s.items.some((x) => !x.done));
    html += `<section class="ln-cont ln-panel" style="--c:${path.color}">
      <div class="ln-cont-h"><span class="ln-cont-ic" aria-hidden="true">${pathIcon(path)}</span>
        <span class="ln-cont-t"><small>Tu ruta${si >= 0 ? ` · etapa ${si + 1} de ${stages.length}: ${esc(stages[si].title)}` : ''}</small><b>${esc(path.title)}</b></span>
        <button type="button" class="ln-link" data-go="path:${esc(path.id)}">Ver la ruta</button></div>
      <div class="ln-cont-bar"><span><i style="width:${pr.t ? Math.round((pr.n / pr.t) * 100) : 0}%"></i></span><small>${pr.n} de ${pr.t} pasos</small></div>
      ${pr.next ? `<button type="button" class="ln-next" data-go="${esc(pr.next.route)}" data-from="path:${esc(path.id)}"><span class="ln-next-ic" aria-hidden="true">${pr.next.icon}</span><span class="ln-row-t"><small>Siguiente paso · ${esc(pr.next.kind)}</small><b>${esc(pr.next.title)}</b></span><span class="ln-next-cta">${UI_ICON.play}${pr.n ? 'Continuar' : 'Empezar'}</span></button>` : '<p class="ln-sub">¡Ruta completada! Elige otra en «Rutas» para seguir subiendo de nivel.</p>'}
    </section>`;
  } else {
    html += rows('Elige tu ruta', 'Dinos tu lugar en el equipo y te armamos el camino: cursos, ejercicios y guías en orden.', PATHS.map((p) => pathRow(p, st)));
  }
  html += rows('Práctica de hoy', left ? `Unos 5 minutos cada uno. Te faltan ${left} XP para la meta de hoy.` : '¡Meta de hoy cumplida! Cada sesión extra suma para tu siguiente nivel.',
    sug.map(({ e, why }) => exRow(e, st, { direct: true, why })));
  if (path) html += `<p class="ln-foot">¿Otro instrumento o rol? <button type="button" class="ln-link" data-tab="paths">Cambiar de ruta</button></p>`;
  return html;
}

function pathRow(p, st) {
  const pr = pathProgress(p, st);
  return row({ go: `path:${p.id}`, color: p.color, icon: pathIcon(p), title: p.title, done: pr.t && pr.n >= pr.t,
    sub: pr.n && pr.next ? `Siguiente: ${pr.next.title}` : p.sub, right: mini(pr.n, pr.t) });
}

function pathsTab() {
  const st = loadProg(), mine = ld(MY_PATH, '');
  return rows('Rutas por rol', 'Cursos, ejercicios y guías en orden para tu lugar en el equipo. Cada paso se marca solo al hacerlo.',
    PATHS.map((p) => pathRow(p, st).replace('class="ln-row', `class="ln-row${p.id === mine ? ' is-mine' : ''}`)));
}

// ── Inicio: panel lateral (nivel, meta del día, racha y logros) ───────────
function hero() {
  const st = loadProg(), xp = P.xpOf(st), today = P.todayXp(st), rank = P.rankOf(xp), lv = P.musicianLevel(xp);
  const goal = Math.min(100, (today / P.DAILY_GOAL_XP) * 100);
  const got = P.achievementsOf(st);
  const ach = P.ACHIEVEMENTS.filter((a) => got[a.id]);
  const nextAch = P.ACHIEVEMENTS.find((a) => !got[a.id]);
  const sug = suggestions(st, myPath(st))[0];
  return `<div class="ln-hero ln-panel">
    <div class="ln-lvl">
      <div class="ln-lvl-h"><span><small>Tu nivel</small><b>Nivel <span class="ln-xp-n">${lv.level}</span></b></span><span class="ln-rank-chip" style="--rc:${rank.color}" title="Rango por XP total">${SI.medal}${esc(rank.name)}</span></div>
      <div class="ln-lvl-bar" role="img" aria-label="${lv.xpInLevel} de ${lv.xpForNext} XP del nivel ${lv.level}"><i style="width:${Math.round(lv.pct * 100)}%"></i></div>
      <small class="ln-lvl-sub">${lv.toNext} XP para el nivel ${lv.level + 1} · ${xp} XP en total</small>
    </div>
    <div class="ln-me">
      <div class="ln-ring" style="--p:${goal}" role="img" aria-label="Hoy ${today} de ${P.DAILY_GOAL_XP} XP"><span><b>${today}</b><small>de ${P.DAILY_GOAL_XP}</small></span></div>
      <div class="ln-me-txt"><b>Meta de hoy</b><p>${today >= P.DAILY_GOAL_XP ? '¡Cumplida! Sigue si quieres.' : 'Una sesión buena (~5 min) la cumple.'}</p></div>
    </div>
    ${sug ? `<button type="button" class="ln-quick" data-go="ex:${esc(sug.e.id)}:${exState(st, sug.e).cur}">${UI_ICON.play}<span><b>Práctica rápida</b><small>${esc(sug.e.title)} · 5 min</small></span></button>` : ''}
    <div class="ln-stats">
      <div class="ln-stat"><span class="ln-stat-ic" style="--ic:#f97316" aria-hidden="true">${SI.flame}</span><span><b>${P.streak(st)}</b><small>días seguidos</small></span></div>
      <div class="ln-stat" title="${esc(ach.map((a) => a.title).join(' · '))}"><span class="ln-stat-ic" style="--ic:#f59e0b" aria-hidden="true">${SI.trophy}</span><span><b>${ach.length}/${P.ACHIEVEMENTS.length}</b><small>${nextAch ? `Próximo: ${esc(nextAch.title)}` : 'logros'}</small></span></div>
    </div>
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

function exercisesTab() {
  const st = loadProg();
  const list = role ? EXERCISES.filter((e) => (e.roles || []).includes(role)) : EXERCISES;
  const chips = `<div class="ln-chips"><button type="button" class="ln-chip${!role ? ' is-on' : ''}" data-role="">Todos</button>${ROLES.map((r) => `<button type="button" class="ln-chip${role === r ? ' is-on' : ''}" data-role="${esc(r)}">${esc(r)}</button>`).join('')}
      <span style="flex:1"></span><button type="button" class="ln-chip" data-act="latin" title="Cómo se nombran las notas">${getLatinNames() ? 'Do Re Mi' : 'C D E'}</button></div>`;
  return `${chips}
    <p class="ln-sub ln-howto">Cada ejercicio tiene niveles: acierta ${UNLOCK_SCORE} de ${SESSION_LENGTH} para abrir el siguiente. Los puntos muestran los que llevas.</p>
    ${GROUPS.map((g) => {
      const items = list.filter((e) => e.group === g.id);
      const done = items.reduce((a, e) => a + exState(st, e).passed, 0), tot = items.reduce((a, e) => a + e.levels, 0);
      return rows(g.title, g.subtitle || '', items.map((e) => exRow(e, st)), items.length ? mini(done, tot) : '');
    }).join('')}`;
}

function coursesTab() {
  const VID = ic('<rect x="2" y="5" width="20" height="14" rx="3"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>'), TXT = ic('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>');
  const irow = (c) => { const p = icourseProgress(c); return row({ go: `icourse:${c.id}`, color: c.color, icon: icourseIcon(c), title: c.title, sub: c.subtitle, done: p.t && p.n >= p.t, right: mini(p.n, p.t) }); };
  const crow = (c) => { const n = courseProgress(c), t = c.lessons.length; return row({ go: `course:${c.id}`, color: hueOf(c.id), icon: c.kind === 'video' ? VID : TXT, title: c.title, sub: `${c.kind === 'video' ? 'Vídeo' : 'Práctica'}${c.level ? ' · ' + c.level : ''} · ${c.description || ''}`, done: t && n >= t, right: mini(n, t) }); };
  const vids = COURSES.filter((c) => c.kind === 'video' && c.id !== 'v-biblioteca'), texts = COURSES.filter((c) => c.kind === 'text');
  const cats = [...new Set(texts.map((c) => c.category))];
  const started = [...ICOURSES.filter((c) => { const p = icourseProgress(c); return p.n > 0 && p.n < p.t; }).map(irow), ...COURSES.filter((c) => { const n = courseProgress(c); return n > 0 && n < c.lessons.length; }).map(crow)];
  const chips = `<div class="ln-chips"><button type="button" class="ln-chip${!topic ? ' is-on' : ''}" data-topic="">Todos</button>${TOPICS.map((t) => `<button type="button" class="ln-chip${topic === t ? ' is-on' : ''}" data-topic="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
  if (topic) {
    const has = (id) => (COURSE_TOPICS[id] || []).includes(topic);
    const paths = PATHS.filter((p) => p.stages.some((s) => s.steps.some((r) => { const [k, id] = r.split(':'); return (k === 'course' || k === 'icourse') && has(id); })));
    return `${chips}
      ${rows(`Cursos de ${topic}`, '', [...ICOURSES.filter((c) => has(c.id)).map(irow), ...COURSES.filter((c) => c.id !== 'v-biblioteca' && has(c.id)).map(crow)])}
      ${rows('Rutas con estos cursos', '', paths.map((p) => pathRow(p, loadProg())))}`;
  }
  return `${chips}
    ${rows('Continuar', '', started)}
    ${rows('Aprende a leer música', 'Interactivos: escuchas, respondes y practicas.', ICOURSES.map(irow))}
    ${rows('Cursos en vídeo', 'Lecciones seleccionadas, con repaso, reflexión y práctica.', vids.map(crow))}
    ${cats.map((cat) => rows(cat, '', texts.filter((c) => c.category === cat).map(crow))).join('')}`;
}

function resourcesTab() {
  const lib = COURSES.find((c) => c.id === 'v-biblioteca');
  const links = lib ? lib.lessons.map((l) => { const m = l.content.match(/\[enlace:([^|\]]+)\|([^\]]+)\]/); return m ? { title: l.title, url: m[1], label: m[2], desc: l.content.split('\n')[0].replace(/\[enlace:[^\]]+\]/, '').trim() } : null; }).filter(Boolean) : [];
  const chans = channelsFrom(COURSES);
  const tools = [['metro', 'Metrónomo', 'ritmo', 'Tempo y compás para ensayar'], ['tuner', 'Afinador', 'oido', 'Afina antes de cada canción'], ['tone', 'Piano y tono de referencia', 'acordes', 'La nota para empezar a cantar'], ['chords', 'Detectar acordes', 'lectura', 'Saca los acordes de una grabación'], ['grooves', 'Caja de ritmos', 'ritmo', 'Ritmos para ensayar sin batería'], ['guitar', 'Guitarra y bajo', 'instrumentos', 'Acordes, rasgueo y bajo de la canción']];
  const KIND = { web: 'Artículo', pdf: 'PDF', playlist: 'Lista de YouTube' };
  const CHECK = ic('<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>');
  const BIBLE = ic('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>');
  const seen = new Set(ld(GUIDE_SEEN, []));
  const guides = [
    row({ go: 'guide:campo', color: '#7c3aed', icon: GROUP_ICON.acordes, title: 'Campo armónico', sub: 'Los 7 acordes de cada tono y las progresiones más usadas, para escucharlas.', right: seen.has('campo') ? '<small class="ln-tag">Abierta</small>' : '' }),
    row({ go: 'guide:checklists', color: '#16a34a', icon: CHECK, title: 'Listas de verificación', sub: 'Antes del ensayo, del domingo y del sonido: que no se olvide nada.', right: seen.has('checklists') ? '<small class="ln-tag">Abierta</small>' : '' }),
    row({ go: 'guide:versiculos', color: '#ca8a04', icon: BIBLE, title: 'Adoración en la Biblia', sub: 'Versículos para el corazón del adorador, con su aplicación.', right: seen.has('versiculos') ? '<small class="ln-tag">Abierta</small>' : '' }),
  ];
  const toolRows = tools.map(([id, t, grp, d]) => row({ go: `tool:${id}`, color: hueOf(id), icon: GROUP_ICON[grp], title: t, sub: `${d} · se abre en Pads` }));
  const linkRows = links.map((l) => row({ url: l.url, color: '#0891b2', icon: DOC_ICON, title: l.title, sub: `Gratis · ${l.desc || l.label}` }));
  return `${rows('Guías interactivas', '', guides)}
    ${rows('Herramientas', '', toolRows)}
    ${rows('Libros y guías gratuitas', '', linkRows)}
    ${RES_CATEGORIES.map((cat) => rows(cat, '', LIBRARY.filter((x) => x.category === cat).map((x) => row({ url: x.url, color: x.kind === 'playlist' ? '#dc2626' : x.kind === 'pdf' ? '#ea580c' : hueOf(x.title), icon: x.kind === 'playlist' ? PLAY_ICON : DOC_ICON, title: x.title, sub: [KIND[x.kind] || 'Recurso', x.author, x.desc].filter(Boolean).join(' · ') })))).join('')}
    ${chans.length ? `<section class="ln-section"><h3>Canales para seguir</h3><div class="ln-chips">${chans.map((c) => `<button type="button" class="ln-chip" data-url="https://www.youtube.com/results?search_query=${encodeURIComponent(c.name)}">${UI_ICON.youtube}${esc(c.name)}</button>`).join('')}</div></section>` : ''}`;
}

function home() {
  setLatinNames(ld('livepads.learn.latin', true));
  // Pantalla completa: progreso y equipo a la izquierda; pestañas y contenido a la derecha.
  host.innerHTML = `<div class="ln-home">
    <aside class="ln-side">${hero()}</aside>
    <div class="ln-main">
      <div class="ln-tabs" role="tablist">${[['today', 'Para ti'], ['paths', 'Rutas'], ['exercises', 'Ejercicios'], ['courses', 'Cursos'], ['resources', 'Recursos']].map(([k, l]) => `<button type="button" role="tab" class="ln-tab${tab === k ? ' is-on' : ''}" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
      <div class="ln-tabbody">${tab === 'today' ? todayTab() : tab === 'paths' ? pathsTab() : tab === 'courses' ? coursesTab() : tab === 'resources' ? resourcesTab() : exercisesTab()}</div>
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
