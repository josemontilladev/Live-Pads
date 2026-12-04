// ─────────────────────────────────────────────────────────────────────────
// Aprender · cursos (vídeo y texto), cursos interactivos y guías.
//  · Curso: índice por módulos + lección (vídeo de YouTube dentro de la app, texto con formato,
//    [bpm:NN] → metrónomo, [enlace:…] → abrir), repaso con preguntas, reflexión, versículo,
//    notas personales y prácticas (ejercicios, herramientas, guías).
//  · Curso interactivo: paso a paso (explicación, pregunta, práctica) con pentagrama, teclado,
//    ritmo y tablatura que suenan.
//  · Guías: campo armónico (suena), listas de verificación y «Adoración en la Biblia».
// ─────────────────────────────────────────────────────────────────────────

import { COURSES, extrasFor, youtubeId } from './data/courses.js';
import { ICOURSES } from './data/icourses.js';
import { HARMONIC_FIELD, chordsInKey, CHECKLISTS, CHECKLIST_DONE_MESSAGE, VERSE_GUIDE, verseOfWeek } from './data/guides.js';
import { playEvents, stopAll, feedback, preload, audioCtx } from './learnAudio.js';
import { staffSvg, rhythmSvg, tabSvg, keyboardHtml } from './notationView.js';
import { heroHtml, topbarHtml, tint, hueOf, icourseIcon, GROUP_ICON, VIDEO_ICON, TEXT_ICON, UI_ICON, ic } from './learnUi.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ld = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
const PLAYER_PAGE = 'https://gi-setlist.vercel.app/app/player.html';
const DONE_KEY = 'livepads.learn.done', IDONE_KEY = 'livepads.learn.icourse.done';
const METRO_IC = ic('<path d="M9 3h6l4 18H5z"/><path d="M12 17 16 7"/>'), STOP_IC = ic('<rect x="6" y="6" width="12" height="12" rx="2"/>'), LINK_IC = ic('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>');
const metroLabel = (bpm, on) => (on ? `${STOP_IC} Parar metrónomo (${bpm} BPM)` : `${METRO_IC} Practicar con metrónomo a ${bpm} BPM`);
const open = (url) => { try { window.electronAPI?.openExternal ? window.electronAPI.openExternal(url) : window.open(url, '_blank'); } catch (_) {} };

// ── Progreso de lecciones ─────────────────────────────────────────────────
export const doneSet = () => new Set(ld(DONE_KEY, []));
export const lessonKey = (course, i) => `${course.id}-${i}`;
function markDone(key, on = true) { const s = doneSet(); if (on) s.add(key); else s.delete(key); sv(DONE_KEY, [...s]); }
export const courseProgress = (c) => { const s = doneSet(); return c.lessons.filter((_, i) => s.has(lessonKey(c, i))).length; };
export const idoneSet = () => new Set(ld(IDONE_KEY, []));
export const icourseProgress = (c) => { const s = idoneSet(); let n = 0, t = 0; for (const u of c.units) for (const l of u.lessons) { t++; if (s.has(l.id)) n++; } return { n, t }; };

// ── Markdown ligero de las lecciones ──────────────────────────────────────
function inline(t) {
  return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
}
export function renderMd(src) {
  const out = []; let list = null;
  const flush = () => { if (list) { out.push(`<${list.t}>${list.items.map((x) => `<li>${x}</li>`).join('')}</${list.t}>`); list = null; } };
  for (const raw of String(src || '').split('\n')) {
    const line = raw.trimEnd();
    let m;
    if ((m = line.match(/^\[bpm:(\d+)\]$/))) { flush(); out.push(`<button type="button" class="ln-btn" data-bpm="${m[1]}">${metroLabel(m[1], false)}</button>`); continue; }
    if ((m = line.match(/^\[enlace:([^|\]]+)\|([^\]]+)\]$/))) { flush(); out.push(`<button type="button" class="ln-link" data-url="${esc(m[1])}">${LINK_IC}<b>${esc(m[2])}</b></button>`); continue; }
    if ((m = line.match(/^(#{2,3})\s+(.*)/))) { flush(); out.push(`<h3>${inline(m[2])}</h3>`); continue; }
    if ((m = line.match(/^>\s?(.*)/))) { flush(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); continue; }
    if ((m = line.match(/^[-•]\s+(.*)/))) { if (!list || list.t !== 'ul') { flush(); list = { t: 'ul', items: [] }; } list.items.push(inline(m[1])); continue; }
    if ((m = line.match(/^\d+[.)]\s+(.*)/))) { if (!list || list.t !== 'ol') { flush(); list = { t: 'ol', items: [] }; } list.items.push(inline(m[1])); continue; }
    flush();
    if (line.trim()) out.push(`<p>${inline(line).replace(/\[enlace:([^|\]]+)\|([^\]]+)\]/g, (_, u, t) => `<a href="#" data-url="${esc(u)}">${esc(t)}</a>`)}</p>`);
  }
  flush();
  return `<div class="ln-md">${out.join('')}</div>`;
}

// ── Metrónomo sencillo para las lecciones con [bpm:NN] ─────────────────────
let metro = null;
function toggleMetro(bpm, btn) {
  if (metro) { clearInterval(metro.timer); const same = metro.bpm === bpm; metro.btn && (metro.btn.innerHTML = metroLabel(metro.bpm, false)); metro = null; if (same) return; }
  preload('drum').then(() => {
    let n = 0;
    const beat = () => playEvents([{ inst: 'drum', drum: n++ % 4 === 0 ? 'clickAccent' : 'click', t: 0, vel: 0.9 }], { delay: 0.01 });
    beat();
    metro = { bpm, btn, timer: setInterval(beat, 60000 / bpm) };
    if (btn) btn.innerHTML = metroLabel(bpm, true);
  });
}
export function stopLessonMetro() { if (metro) { clearInterval(metro.timer); metro = null; } }

// ── Sonido de los dibujos de los cursos interactivos ───────────────────────
const GT = [64, 59, 55, 50, 45, 40], BT = [43, 38, 33, 28];
export function visualEvents(v) {
  if (!v) return null;
  if (v.v === 'staff' && v.play !== false && v.midis && v.midis.length) {
    if (v.chord) return v.midis.map((m) => ({ inst: 'piano', note: m, t: 0, dur: 2.2, vel: 0.8 / Math.sqrt(v.midis.length) }));
    return v.midis.map((m, i) => ({ inst: 'piano', note: m, t: i * 0.6, dur: 0.9, vel: 0.8 }));
  }
  if (v.v === 'keys' && v.play && v.play.length) return v.play.map((m, i) => ({ inst: 'piano', note: m, t: i * 0.5, dur: 0.8, vel: 0.8 }));
  if (v.v === 'rhythm' && v.events) {
    const beat = 60 / (v.bpm || 80), six = beat / 4, ev = [];
    for (let k = 0; k < 4; k++) ev.push({ inst: 'drum', drum: k === 0 ? 'clickAccent' : 'click', t: k * beat, vel: 0.8 });
    let t = 4 * beat, total = 0;
    for (const e of v.events) { if (!e.rest) ev.push({ inst: 'drum', drum: 'snare', t: t + total * six, vel: 0.9 }); total += e.dur; }
    for (let b = 0; b < Math.ceil(total / 4); b++) ev.push({ inst: 'drum', drum: 'hihat', t: t + b * beat, vel: 0.35 });
    return ev;
  }
  if (v.v === 'tab' && v.notes && v.notes.length) {
    const open = v.bass ? BT : GT, inst = v.bass ? 'bass' : 'guitar';
    if (v.chord) return v.notes.slice().sort((a, b) => b.row - a.row).map((n, i) => ({ inst, note: open[n.row] + n.fret, t: i * 0.03, dur: 2.2, vel: 0.7 / Math.sqrt(v.notes.length) }));
    return v.notes.map((n, i) => ({ inst, note: open[n.row] + n.fret, t: i * 0.55, dur: 0.9, vel: 0.8 }));
  }
  return null;
}
export function visualHtml(v, { reveal = true } = {}) {
  if (!v) return '';
  if (v.v === 'staff') return staffSvg(v.midis || [], { chord: !!v.chord });
  if (v.v === 'keys') return keyboardHtml({ from: 48, to: 71, pcs: v.pcs || [], root: v.root });
  if (v.v === 'rhythm') return rhythmSvg(v.events || [], { beats: Math.max(1, Math.round((v.events || []).reduce((a, e) => a + e.dur, 0) / 4)) });
  if (v.v === 'tab') return tabSvg(v.notes || [], { strings: v.bass ? 4 : 6, labels: v.bass ? ['G', 'D', 'A', 'E'] : ['e', 'B', 'G', 'D', 'A', 'E'], stacked: !!v.chord });
  if (v.v === 'pairs') return `<table class="ln-pairs">${(v.rows || []).map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</table>`;
  return '';
}

// ── Curso (vídeo / texto) ─────────────────────────────────────────────────
export function openCourse(host, courseId, { lesson = null, go } = {}) {
  const c = COURSES.find((x) => x.id === courseId);
  if (!c) { host.innerHTML = '<p class="ln-empty">Curso no encontrado.</p>'; return () => {}; }
  const done = doneSet();
  let li = lesson != null ? lesson : Math.max(0, c.lessons.findIndex((_, i) => !done.has(lessonKey(c, i))));
  let quizState = {};
  function toc() {
    const d = doneSet();
    let h = '', mod = null;
    c.lessons.forEach((l, i) => {
      if (l.module && l.module !== mod) { mod = l.module; h += `<div class="ln-mod">${esc(mod)}</div>`; }
      h += `<button type="button" data-lesson="${i}" class="${i === li ? 'is-on' : ''}${d.has(lessonKey(c, i)) ? ' is-done' : ''}"><i>${d.has(lessonKey(c, i)) ? '✓' : ''}</i><span>${esc(l.title)}${l.minutes ? ` <small>· ${l.minutes} min</small>` : ''}</span></button>`;
    });
    return h;
  }
  function render() {
    stopLessonMetro();
    const l = c.lessons[li], key = lessonKey(c, li), isDone = doneSet().has(key);
    const yt = l.video ? youtubeId(l.video) : null, ex = extrasFor(l);
    const note = ld('livepads.learn.note.' + (yt || key), '');
    quizState = {};
    const quiz = (ex.quiz || []).map((qq, qi) => {
      const order = qq.options.map((_, i) => i).sort(() => Math.random() - 0.5);
      quizState[qi] = { order, answer: qq.answer };
      return `<div class="ln-quiz" data-q="${qi}"><b>${qi + 1}. ${esc(qq.q)}</b><div class="ln-choices">${order.map((oi) => `<button type="button" class="ln-choice" data-qi="${qi}" data-oi="${oi}">${esc(qq.options[oi])}</button>`).join('')}</div><p class="ln-hint" data-why hidden>${esc(qq.why || '')}</p></div>`;
    }).join('');
    const best = ld('livepads.learn.quiz.' + (yt || key), null);
    host.innerHTML = `<div class="ln-player">
      ${topbarHtml({ color: hueOf(c.id), icon: c.kind === 'video' ? VIDEO_ICON : TEXT_ICON, badge: c.kind === 'video' ? 'Curso en vídeo' : 'Práctica', title: esc(c.title), back: { label: 'Cursos', attrs: 'data-act="back"' }, right: `<span class="ln-topbar-prog"><span><i style="width:${Math.round((courseProgress(c) / c.lessons.length) * 100)}%"></i></span>${courseProgress(c)} de ${c.lessons.length} lecciones</span>` })}
      <div class="ln-lesson"><nav class="ln-toc">${toc()}</nav>
      <article class="ln-doc">
        <h2>${esc(l.title)}</h2>
        ${yt ? `<div class="ln-video"><iframe src="${PLAYER_PAGE}?v=${yt}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title="${esc(l.title)}"></iframe></div><div class="ln-actions" style="justify-content:flex-start"><button type="button" class="ln-btn" data-url="https://www.youtube.com/watch?v=${yt}">Abrir en YouTube</button></div>` : ''}
        ${renderMd(l.content)}
        ${(ex.practice || []).length ? `<h3 style="margin:6px 0 0">Practica</h3><div class="ln-actions" style="justify-content:flex-start">${ex.practice.map((p) => `<button type="button" class="ln-btn" data-route="${esc(p.route)}">${esc(p.label)}</button>`).join('')}</div>` : ''}
        ${quiz ? `<h3 style="margin:6px 0 0">Repaso${best != null ? ` <small class="ln-hint">· tu mejor: ${best} de ${ex.quiz.length}</small>` : ''}</h3>${quiz}` : ''}
        ${(ex.reflect || []).length ? `<h3 style="margin:6px 0 0">Para reflexionar</h3><ul class="ln-md">${ex.reflect.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
        ${ex.verse ? `<div class="ln-verse">${esc(ex.verse.text)}<small>${esc(ex.verse.ref)}</small></div>` : ''}
        <h3 style="margin:6px 0 0">Mis notas</h3><textarea class="ln-note" data-ref="note" placeholder="Lo que quieres recordar de esta lección…">${esc(note)}</textarea>
        <div class="ln-actions" style="justify-content:space-between">
          <button type="button" class="ln-btn" data-act="prev" ${li === 0 ? 'disabled' : ''}>← Anterior</button>
          <button type="button" class="ln-btn ${isDone ? '' : 'ln-btn--primary'}" data-act="done">${isDone ? '✓ Hecha (desmarcar)' : 'Marcar como hecha'}</button>
          <button type="button" class="ln-btn" data-act="nextl" ${li >= c.lessons.length - 1 ? 'disabled' : ''}>Siguiente →</button>
        </div>
      </article></div></div>`;
    // Cada lección empieza arriba (con el botón de volver y el título a la vista).
    const sc = host.closest('#workspace-learn'); if (sc) sc.scrollTop = 0;
  }
  function onClick(e) {
    const t = e.target.closest('[data-act], [data-lesson], [data-url], [data-bpm], [data-route], [data-qi]');
    if (!t) return;
    if (t.dataset.url) { e.preventDefault(); open(t.dataset.url); return; }
    if (t.dataset.bpm) { toggleMetro(+t.dataset.bpm, t); return; }
    if (t.dataset.route) { go && go(t.dataset.route); return; }
    if (t.dataset.lesson != null) { li = +t.dataset.lesson; render(); return; }
    if (t.dataset.qi != null) {
      const qi = +t.dataset.qi, oi = +t.dataset.oi, st = quizState[qi];
      if (!st || st.picked != null) return;
      st.picked = oi;
      const good = oi === st.answer;
      feedback(good);
      const box = host.querySelector(`.ln-quiz[data-q="${qi}"]`);
      box.querySelectorAll('.ln-choice').forEach((b) => { b.disabled = true; const o = +b.dataset.oi; if (o === st.answer) b.classList.add('is-ok'); else if (o === oi) b.classList.add('is-bad'); });
      const why = box.querySelector('[data-why]'); if (why && why.textContent) why.hidden = false;
      // Todas respondidas: se guarda la mejor nota; perfecto → lección hecha.
      if (Object.values(quizState).every((x) => x.picked != null)) {
        const l = c.lessons[li], yt = l.video ? youtubeId(l.video) : null;
        const score = Object.values(quizState).filter((x) => x.picked === x.answer).length;
        const qk = 'livepads.learn.quiz.' + (yt || lessonKey(c, li)); sv(qk, Math.max(score, ld(qk, 0) || 0));
        if (score === Object.keys(quizState).length) { markDone(lessonKey(c, li)); window.showToast?.('¡Repaso perfecto! Lección completada.', 'success'); const b = host.querySelector(`.ln-toc [data-lesson="${li}"]`); if (b) { b.classList.add('is-done'); b.querySelector('i').textContent = '✓'; } }
      }
      return;
    }
    const act = t.dataset.act;
    if (act === 'back') { dispose(); go && go('home:courses'); return; }
    if (act === 'prev' && li > 0) { li--; render(); return; }
    if (act === 'nextl' && li < c.lessons.length - 1) { li++; render(); return; }
    if (act === 'done') { const k = lessonKey(c, li); markDone(k, !doneSet().has(k)); render(); }
  }
  function onInput(e) {
    if (!e.target.matches('[data-ref="note"]')) return;
    const l = c.lessons[li], yt = l.video ? youtubeId(l.video) : null;
    sv('livepads.learn.note.' + (yt || lessonKey(c, li)), e.target.value);
  }
  host.addEventListener('click', onClick);
  host.addEventListener('input', onInput);
  function dispose() { stopLessonMetro(); host.removeEventListener('click', onClick); host.removeEventListener('input', onInput); }
  render();
  return dispose;
}

// ── Curso interactivo ─────────────────────────────────────────────────────
export function openICourse(host, courseId, { lessonId = null, go } = {}) {
  const c = ICOURSES.find((x) => x.id === courseId);
  if (!c) { host.innerHTML = '<p class="ln-empty">Curso no encontrado.</p>'; return () => {}; }
  const all = c.units.flatMap((u) => u.lessons.map((l) => ({ ...l, unit: u.title })));
  let lesson = null, step = 0, picked = null;
  function list() {
    const d = idoneSet();
    const p = icourseProgress(c);
    const nextL = all.find((l) => !d.has(l.id));
    let n = 0;
    host.innerHTML = `<div class="ln-detail">${heroHtml({
        color: c.color || 'var(--accent)', icon: icourseIcon(c), badge: 'Curso interactivo', title: c.title, sub: c.subtitle,
        chips: [{ icon: UI_ICON.book, text: `${p.t} lecciones` }, { icon: UI_ICON.layers, text: `${c.units.length} unidades` }, { icon: UI_ICON.clock, text: `${all.reduce((s, l) => s + l.steps.length, 0)} pasos` }],
        back: { label: 'Cursos', attrs: 'data-act="back"' },
        cta: nextL ? { label: p.n ? `Continuar: ${nextL.title}` : 'Empezar el curso', attrs: `data-lid="${esc(nextL.id)}"` } : null,
        progress: { n: p.n, t: p.t, label: `${p.n} de ${p.t} lecciones hechas` },
      })}
      <div class="ln-units" style="--c:${tint(c.color || 'var(--accent)')}">${c.units.map((u, ui) => `<section class="ln-unit"><header><span class="ln-unit-n">Unidad ${ui + 1}</span><h3>${esc(u.title)}</h3><p>${esc(u.desc)}</p></header><ol class="ln-unit-list">${u.lessons.map((l) => { n++; const done = d.has(l.id); return `<li><button type="button" class="ln-lrow${done ? ' is-done' : ''}${nextL && nextL.id === l.id ? ' is-next' : ''}" data-lid="${esc(l.id)}"><span class="ln-lrow-n">${done ? UI_ICON.check : n}</span><span class="ln-lrow-t"><b>${esc(l.title)}</b><small>${l.steps.length} pasos${done ? ' · hecha' : nextL && nextL.id === l.id ? ' · la siguiente' : ''}</small></span><span class="ln-lrow-go" aria-hidden="true">›</span></button></li>`; }).join('')}</ol></section>`).join('')}</div>
    </div>`;
    const sc = host.closest('#workspace-learn'); if (sc) sc.scrollTop = 0;
  }
  function render() {
    if (!lesson) { list(); return; }
    const st = lesson.steps[step], last = step >= lesson.steps.length - 1;
    const ev = st.visual ? visualEvents(st.visual) : null;
    let body = '';
    if (st.t === 'teach') body = `${st.title ? `<div class="ln-prompt">${esc(st.title)}</div>` : ''}<div class="ln-md" style="max-width:680px;white-space:pre-line">${esc(st.body)}</div>`;
    if (st.t === 'quiz') body = `<div class="ln-prompt">${esc(st.question)}</div><div class="ln-choices">${st.options.map((o, i) => `<button type="button" class="ln-choice${picked != null && i === st.answer ? ' is-ok' : ''}${picked != null && i === picked && picked !== st.answer ? ' is-bad' : ''}" data-opt="${i}" ${picked != null ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div>${picked != null ? `<div class="ln-feedback ${picked === st.answer ? 'is-ok' : 'is-bad'}">${esc(st.explain || '')}</div>` : ''}`;
    if (st.t === 'practice') body = `<div class="ln-prompt">${esc(st.label)}</div><p class="ln-hint">Una sesión corta del ejercicio para fijar lo aprendido.</p><div class="ln-actions"><button type="button" class="ln-listen" data-ex="${esc(st.exercise)}" data-lvl="${st.level || 1}">${UI_ICON.play}Practicar</button></div>`;
    host.innerHTML = `<div class="ln-player" style="--c:${tint(c.color || 'var(--accent)')}">${topbarHtml({ color: c.color || 'var(--accent)', icon: icourseIcon(c), badge: c.title, title: esc(lesson.title), back: { label: c.title, attrs: 'data-act="lessons"' }, right: `<span class="ln-progress">${lesson.steps.map((_, i) => `<span class="${i < step ? 'is-ok' : i === step ? 'is-now' : ''}"></span>`).join('')}</span><small class="ln-topbar-count">Paso ${step + 1} de ${lesson.steps.length}</small>` })}
      <div class="ln-stage">${body}${st.visual ? `<div class="ln-visual">${visualHtml(st.visual)}</div>` : ''}${ev ? `<button type="button" class="ln-listen is-soft" data-act="play">${UI_ICON.speaker}Escuchar</button>` : ''}
        <div class="ln-actions"><button type="button" class="ln-btn" data-act="prev" ${step === 0 ? 'disabled' : ''}>← Atrás</button><button type="button" class="ln-btn ln-btn--primary" data-act="cont" ${st.t === 'quiz' && picked == null ? 'disabled' : ''}>${last ? 'Terminar lección' : 'Continuar'}</button></div>
      </div></div>`;
  }
  function onClick(e) {
    const t = e.target.closest('[data-act], [data-lid], [data-opt], [data-ex]');
    if (!t) return;
    if (t.dataset.lid) { lesson = all.find((l) => l.id === t.dataset.lid); step = 0; picked = null; render(); return; }
    if (t.dataset.ex) { go && go(`ex:${t.dataset.ex}:${t.dataset.lvl}`); return; }
    if (t.dataset.opt != null && lesson) { const st = lesson.steps[step]; if (picked != null) return; picked = +t.dataset.opt; feedback(picked === st.answer); render(); return; }
    const act = t.dataset.act;
    if (act === 'back') { dispose(); go && go('home:courses'); return; }
    if (act === 'lessons') { stopAll(); lesson = null; render(); return; }
    if (act === 'play' && lesson) { const ev = visualEvents(lesson.steps[step].visual); if (ev) playEvents(ev); return; }
    if (act === 'prev' && lesson && step > 0) { stopAll(); step--; picked = null; render(); return; }
    if (act === 'cont' && lesson) {
      stopAll();
      if (step >= lesson.steps.length - 1) {
        const d = idoneSet(); d.add(lesson.id); sv(IDONE_KEY, [...d]);
        window.showToast?.(`Lección completada: ${lesson.title}`, 'success');
        const i = all.findIndex((l) => l.id === lesson.id);
        lesson = all[i + 1] || null; step = 0; picked = null; render(); return;
      }
      step++; picked = null; render();
    }
  }
  function onKey(e) {
    if (!host.isConnected || host.closest('.hidden') || !lesson) return;
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    if (e.key === 'Enter') { const b = host.querySelector('[data-act="cont"]'); if (b && !b.disabled) { e.preventDefault(); b.click(); } }
  }
  host.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey, true);
  function dispose() { stopAll(); host.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey, true); }
  if (lessonId) { lesson = all.find((l) => l.id === lessonId) || null; }
  render();
  return dispose;
}

// ── Guías ─────────────────────────────────────────────────────────────────
export function openGuide(host, guide, { go } = {}) {
  let key = ld('livepads.learn.fieldKey', 0);
  function field() {
    const chords = chordsInKey(key);
    return `<p class="ln-hint" style="text-align:left">${esc(HARMONIC_FIELD.intro || '')}</p>
      <div class="ln-chips">${HARMONIC_FIELD.names.map((n, i) => `<button type="button" class="ln-chip${i === key ? ' is-on' : ''}" data-key="${i}">${esc(n)}</button>`).join('')}</div>
      <div class="ln-grid">${chords.map((c, i) => `<button type="button" class="ln-card" data-chord="${i}"><span class="ln-hint" style="text-align:left">${esc(c.roman)}</span><b style="font-size:20px">${esc(c.chord)}</b><small>${esc(c.role)}</small></button>`).join('')}</div>
      <h3>Progresiones comunes</h3>
      <div class="ln-grid">${HARMONIC_FIELD.progressions.map((p, i) => `<button type="button" class="ln-card" data-prog="${i}"><b>${esc(p.name)}</b><small>${p.degrees.map((d) => esc(chords[d] ? chords[d].chord : '')).join(' – ')}</small><small>${esc(p.desc)}</small><span class="ln-meta">${UI_ICON.speaker}Escuchar</span></button>`).join('')}</div>`;
  }
  function checklists() {
    const st = ld('livepads.learn.checks', {});
    return CHECKLISTS.map((l, li) => {
      const items = l.items.map((it, ii) => `<label class="ln-link" style="cursor:pointer"><input type="checkbox" data-check="${li}:${ii}" ${st[`${li}:${ii}`] ? 'checked' : ''}> <span>${esc(it)}</span></label>`).join('');
      const all = l.items.every((_, ii) => st[`${li}:${ii}`]);
      return `<section class="ln-section"><h3>${esc(l.title)}</h3>${items}${all ? `<p class="ln-feedback is-ok">${esc(CHECKLIST_DONE_MESSAGE)}</p>` : ''}<div class="ln-actions" style="justify-content:flex-start"><button type="button" class="ln-btn" data-reset="${li}">Empezar de nuevo</button></div></section>`;
    }).join('');
  }
  function verses() {
    const w = verseOfWeek();
    return `<div class="ln-verse" style="font-size:16px">${esc(w.text)}<small>${esc(w.ref)} · versículo de la semana</small><p style="font-style:normal;margin:8px 0 0">${esc(w.apply)}</p></div>
      ${VERSE_GUIDE.map((v) => `<div class="ln-link" style="cursor:default;flex-direction:column;align-items:flex-start"><b>${esc(v.ref)}</b><span style="font-style:italic">${esc(v.text)}</span><small>${esc(v.apply)}</small></div>`).join('')}`;
  }
  const TITLES = { campo: 'Campo armónico', checklists: 'Listas de verificación', versiculos: 'Adoración en la Biblia' };
  function render() {
    const GH = { campo: ['#7c3aed', GROUP_ICON.acordes, 'Los 7 acordes de cada tono y las progresiones más usadas, para escucharlas.'], checklists: ['#16a34a', ic('<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>'), 'Antes del ensayo, del domingo y del sonido: que no se olvide nada.'], versiculos: ['#ca8a04', UI_ICON.book, 'Versículos para el corazón del adorador, con su aplicación.'] }[guide] || ['#7c3aed', UI_ICON.book, ''];
    host.innerHTML = `<div class="ln-detail">${heroHtml({ color: GH[0], icon: GH[1], badge: 'Guía interactiva', title: TITLES[guide] || 'Guía', sub: GH[2], back: { label: 'Recursos', attrs: 'data-act="back"' } })}
      <div class="ln-section ln-guide-body">${guide === 'campo' ? field() : guide === 'checklists' ? checklists() : verses()}</div></div>`;
  }
  function onClick(e) {
    const t = e.target.closest('[data-act], [data-key], [data-chord], [data-prog], [data-reset]');
    if (!t) return;
    if (t.dataset.act === 'back') { dispose(); go && go('home:resources'); return; }
    if (t.dataset.key != null) { key = +t.dataset.key; sv('livepads.learn.fieldKey', key); render(); return; }
    const chords = chordsInKey(key);
    const chordEv = (c, t0) => c.midis.map((m) => ({ inst: 'piano', note: m, t: t0, dur: 1.4, vel: 0.8 / Math.sqrt(c.midis.length) }));
    if (t.dataset.chord != null) { playEvents(chordEv(chords[+t.dataset.chord], 0)); return; }
    if (t.dataset.prog != null) { const p = HARMONIC_FIELD.progressions[+t.dataset.prog]; playEvents(p.degrees.flatMap((d, i) => chordEv(chords[d], i * 1.2))); return; }
    if (t.dataset.reset != null) { const st = ld('livepads.learn.checks', {}); for (const k of Object.keys(st)) if (k.startsWith(t.dataset.reset + ':')) delete st[k]; sv('livepads.learn.checks', st); render(); }
  }
  function onChange(e) {
    const c = e.target.closest('[data-check]'); if (!c) return;
    const st = ld('livepads.learn.checks', {}); st[c.dataset.check] = c.checked; sv('livepads.learn.checks', st); render();
  }
  host.addEventListener('click', onClick);
  host.addEventListener('change', onChange);
  function dispose() { stopAll(); host.removeEventListener('click', onClick); host.removeEventListener('change', onChange); }
  render();
  return dispose;
}
export { audioCtx };
