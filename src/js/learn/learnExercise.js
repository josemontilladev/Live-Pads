// ─────────────────────────────────────────────────────────────────────────
// Aprender · un ejercicio: sesión de 10 preguntas en un nivel (como GI App).
// Respuestas: opciones, teclado, mástil, ritmo (marcar con toques o Espacio) y cantar (micrófono).
// Al terminar: estrellas, XP, logros y (si hay sesión iniciada) la XP de la semana sube al
// ranking del equipo.
// ─────────────────────────────────────────────────────────────────────────

import { exerciseById, makeRng, getLatinNames, GROUPS } from './exerciseBank.js';
import { topbarHtml, tint, GROUP_ICON, UI_ICON } from './learnUi.js';
import { nextQuestion, createHistory, SESSION_LENGTH, sessionSummary } from './session.js';
import { checkChoice, pianoTap, checkPiano, pianoFeedback, checkFret, scoreRhythmSpec, rhythmTimeline, createSingTracker, detectPitch, noteName, centsFromTarget, SING_TIMEOUT_MS } from './answerCheck.js';
import { playEvents, playNote, stopAll, feedback, openMic, audioCtx, preload } from './learnAudio.js';
import { staffSvg, rhythmSvg, tabSvg, keyboardHtml, fretboardHtml, freqBarHtml, rhythmOnsets } from './notationView.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nm = (m) => noteName(m, getLatinNames());
let CURRENT = null;
/** Para las pruebas: la pregunta que está en pantalla. */
export const _lnCurrent = () => CURRENT;

/**
 * Abre un ejercicio en `host`. opts: { level, onDone(result), onBack() }.
 * result = { exerciseId, group, level, correct, total }.
 */
export function runExercise(host, exerciseId, { level = 1, onDone, onBack } = {}) {
  const ex = exerciseById(exerciseId);
  if (!ex) { host.innerHTML = `<p class="ln-empty">No se encontró el ejercicio «${esc(exerciseId)}».</p>`; return () => {}; }
  const rng = makeRng();
  let history = createHistory();
  let idx = 0, correct = 0, results = [];
  let q = null, answered = false, ok = false, picked = null;
  let taps = [], fretPick = null;
  let rh = null;     // { phase, start, taps, timer, res }
  let sing = null;   // { stop, tracker, timer, cents, hz }
  let disposed = false;
  if (ex.sound && ex.sound !== 'drums') preload(ex.sound); else preload('drum');
  preload('piano');

  function nextQ() {
    const r = nextQuestion(ex, level, history, rng);
    history = r.history; q = r.question; CURRENT = q;
    answered = false; ok = false; picked = null; taps = []; fretPick = null; rh = null; stopSing();
    render();
    if (q.audio && q.kind !== 'rhythm') setTimeout(() => { if (!disposed && !answered) playEvents(q.audio); }, 250);
  }
  function finish(res) {
    if (answered) return;
    answered = true; ok = !!res;
    if (ok) correct++;
    results[idx] = ok;
    feedback(ok);
    stopSing();
    if (q.revealAudio) setTimeout(() => { if (!disposed) playEvents(q.revealAudio); }, 650);
    render();
  }
  function advance() {
    if (!answered) return;
    idx++;
    if (idx >= SESSION_LENGTH) { stopAll(); summary(); return; }
    nextQ();
  }

  // ── Dibujo ──
  function progressBar() {
    return `<div class="ln-progress">${Array.from({ length: SESSION_LENGTH }, (_, i) => `<span class="${i < results.length && results[i] != null ? (results[i] ? 'is-ok' : 'is-bad') : i === idx ? 'is-now' : ''}"></span>`).join('')}</div>`;
  }
  function visuals() {
    let h = '';
    if (q.tab) h += `<div class="ln-visual">${tabSvg(q.tab.notes, { strings: q.tab.strings, labels: q.tab.labels })}</div>`;
    if (q.fret && q.kind !== 'fret') {
      const f = q.fret;
      const marks = [{ row: f.row, fret: f.fret, kind: answered ? (ok ? 'ok' : 'dot') : 'q', label: answered ? f.note : '?' }];
      h += `<div class="ln-visual">${fretboardHtml({ strings: f.strings, frets: Math.max(5, Math.min(15, f.fret + 3)), marks, labels: f.strings === 4 ? ['G', 'D', 'A', 'E'] : ['e', 'B', 'G', 'D', 'A', 'E'] })}</div>`;
    }
    if (q.staff && q.kind !== 'rhythm') {
      const shown = answered || q.staffShown;
      h += `<div class="ln-visual">${staffSvg(q.staff, { chord: q.staffChord, dim: !shown, colors: answered ? q.staff.map(() => (ok ? 'var(--ln-ok)' : 'var(--accent)')) : null, h: q.kind === 'sing' ? 110 : 150 })}</div>`;
    }
    if (q.kind === 'rhythm') h += rhythmVisual();
    if (answered && q.beats) h += `<div class="ln-beats">${q.beats.map((b) => (b < 0 ? '<i style="width:8px"></i>' : `<span class="${b === 2 ? 'is-accent is-on' : b === 1 ? 'is-on' : ''}" style="${b === 0 ? 'width:22px;height:22px;opacity:.6' : ''}"></span>`)).join('')}</div>`;
    if (answered && q.hz) h += `<div class="ln-visual">${freqBarHtml(q.hz, { reveal: true })}</div>`;
    if (answered && q.choiceRhythms) h += `<div class="ln-visual"><p class="ln-hint">Este era el ritmo</p>${rhythmSvg(q.choiceRhythms[q.answer], { colors: q.choiceRhythms[q.answer].map(() => 'var(--ln-ok)'), h: 100 })}</div>`;
    if (answered && q.pcs && q.kind === 'choice') h += `<div class="ln-visual">${keyboardHtml({ from: 48, to: 71, pcs: q.pcs, root: q.root })}</div>`;
    if (answered && q.notation && q.rhythm && !q.rhythm.events) h += `<div class="ln-visual"><p class="ln-hint">Así se escribe</p>${rhythmSvg(q.notation, { h: 100 })}</div>`;
    return h;
  }
  function rhythmVisual() {
    const rs = q.rhythm;
    const stage = rh ? `<p class="ln-hint" data-ref="rhstage">${esc(rh.stage || '')}</p>` : '';
    const res = rh && rh.res;
    if (rs.events) {
      const ons = rhythmOnsets(rs.events);
      let k = 0;
      const colors = res ? rs.events.map((e) => { if (e.rest) return null; const c = res.hitSlots.includes(ons[k]) ? 'var(--ln-ok)' : 'var(--ln-bad)'; k++; return c; }) : null;
      return `<div class="ln-visual">${stage}${rhythmSvg(rs.events, { beats: rs.beats, colors, dim: rs.hidden && !res && !answered, progress: rh && rh.progress != null && !(rs.hidden && !rh.inPlay) ? rh.progress : null })}</div>`;
    }
    // «Toca el ritmo»: rejilla de puntos (pulsos × subdivisiones).
    const n = rs.beats * rs.subdiv;
    let cells = '';
    for (let i = 0; i < n; i++) {
      const on = rs.slots.includes(i);
      const hit = res && res.hitSlots && res.hitSlots.includes(i);
      cells += `<span class="ln-rg${i % rs.subdiv === 0 ? ' is-beat' : ''}${on ? ' is-on' : ''}${res && on ? (hit ? ' is-ok' : ' is-bad') : ''}"></span>`;
    }
    const pos = rh && rh.progress != null ? `<i class="ln-rg-head" style="left:${rh.progress * 100}%"></i>` : '';
    return `<div class="ln-visual">${stage}<div class="ln-rgrid" style="--n:${n}">${cells}${pos}</div></div>`;
  }
  function input() {
    if (q.kind === 'choice') {
      if (q.choiceRhythms) return `<div class="ln-choices">${q.choiceRhythms.map((r, i) => `<button type="button" class="ln-choice${answered && i === q.answer ? ' is-ok' : ''}${answered && i === picked && !ok ? ' is-bad' : ''}" data-choice="${i}" ${answered ? 'disabled' : ''}><b>${i + 1}</b>${rhythmSvg(r, { h: 80, dim: answered && i !== q.answer && i !== picked })}</button>`).join('')}</div>`;
      return `<div class="ln-choices">${q.choices.map((c, i) => `<button type="button" class="ln-choice${answered && i === q.answer ? ' is-ok' : ''}${answered && i === picked && !ok ? ' is-bad' : ''}" data-choice="${i}" ${answered ? 'disabled' : ''}>${esc(c)}</button>`).join('')}</div>`;
    }
    if (q.kind === 'piano') {
      const sp = q.piano, need = sp.answer.length;
      const lit = {};
      if (answered) { const fb = pianoFeedback(q, taps); for (const [m, v] of Object.entries(fb)) lit[m] = v === 'good' ? 'ok' : v === 'bad' ? 'bad' : 'hint'; }
      else for (const m of taps) lit[m] = 'on';
      return `${keyboardHtml({ from: sp.low, to: sp.high, lit, names: (m) => nm(m) })}
        ${!answered && need > 1 ? `<div class="ln-actions"><span class="ln-hint">${taps.length} de ${need} notas</span>${taps.length ? '<button type="button" class="ln-btn" data-act="undo">Borrar última</button>' : ''}${!sp.autoCheck ? `<button type="button" class="ln-btn ln-btn--primary" data-act="check" ${taps.length === need ? '' : 'disabled'}>Comprobar</button>` : ''}</div>` : ''}`;
    }
    if (q.kind === 'fret') {
      const f = q.fretIn;
      const marks = [];
      if (fretPick) marks.push({ row: fretPick.row, fret: fretPick.fret, kind: !answered ? 'dot' : ok ? 'ok' : 'bad' });
      if (answered && !ok) marks.push({ row: f.targetRow, fret: f.firstFret, kind: 'ok', label: nm(f.targetPc + 60).replace(/\d+$/, '') });
      const labels = f.open.map((m) => nm(m).replace(/\d+$/, ''));
      return fretboardHtml({ strings: f.open.length, frets: 12, marks, labels });
    }
    if (q.kind === 'rhythm') {
      if (!rh) return `<div class="ln-actions"><button type="button" class="ln-listen" data-act="rh-start" ${answered ? 'disabled' : ''}>${UI_ICON.play}Empezar</button></div><p class="ln-hint">Suenan 4 clics de cuenta; marca el ritmo con el botón grande o con la barra espaciadora.</p>`;
      if (rh.phase === 'running') return `<button type="button" class="ln-tap" data-act="tap">Toca aquí · Espacio</button>`;
      return '';
    }
    if (q.kind === 'sing') {
      const target = nm(q.sing.targetMidi).replace(/\d+$/, '');
      if (!sing) return `<div class="ln-sing"><div class="ln-sing-note">${esc(target)}</div><div class="ln-actions">${q.audio ? '<button type="button" class="ln-btn" data-act="listen">Escuchar la nota</button>' : ''}<button type="button" class="ln-listen" data-act="sing" ${answered ? 'disabled' : ''}>${UI_ICON.mic}Cantar</button></div><p class="ln-hint">Canta la nota y sostenla un momento (cualquier octava vale).</p></div>`;
      const c = sing.cents;
      return `<div class="ln-sing"><div class="ln-sing-note">${esc(target)}</div><div class="ln-sing-meter"><i data-ref="needle" style="left:${c == null ? 50 : Math.max(0, Math.min(100, 50 + c / 2))}%"></i></div><div class="ln-sing-hold"><i data-ref="hold" style="width:0%"></i></div><p class="ln-hint" data-ref="singtxt">Escuchando…</p><button type="button" class="ln-btn" data-act="sing-stop">Parar</button></div>`;
    }
    return '';
  }
  function render() {
    if (disposed) return;
    const g = GROUPS.find((x) => x.id === ex.group);
    host.innerHTML = `<div class="ln-player" style="--c:${tint(g ? g.color : 'var(--accent)')}">
      ${topbarHtml({ color: g ? g.color : 'var(--accent)', icon: GROUP_ICON[ex.group] || GROUP_ICON.oido, badge: `Nivel ${level} · ${ex.levelNames[level - 1] || ''}`, title: esc(ex.title), back: { label: 'Salir', attrs: 'data-act="back"' }, right: `${progressBar()}<small class="ln-topbar-count">Pregunta ${Math.min(idx + 1, SESSION_LENGTH)} de ${SESSION_LENGTH}</small>` })}
      <div class="ln-stage">
        ${q.tag ? `<span class="ln-chip" style="pointer-events:none">${esc(q.tag)}</span>` : ''}
        <div class="ln-prompt">${esc(q.prompt)}</div>
        ${q.audio && q.kind !== 'rhythm' && q.kind !== 'sing' ? `<button type="button" class="ln-listen is-soft" data-act="listen">${UI_ICON.speaker}Escuchar otra vez <small>(R)</small></button>` : ''}
        ${visuals()}
        ${input()}
        ${answered ? `<div class="ln-feedback ${ok ? 'is-ok' : 'is-bad'}"><b>${ok ? '¡Bien!' : 'No era esa.'}</b> ${esc(q.explanation || '')}${!ok && q.hint ? `<br><small>${esc(q.hint)}</small>` : ''}</div>
          <div class="ln-actions"><button type="button" class="ln-btn ln-btn--primary" data-act="next">${idx + 1 >= SESSION_LENGTH ? 'Ver resultado' : 'Siguiente'} <small>(Enter)</small></button></div>` : ''}
      </div></div>`;
  }
  function summary() {
    const sm = sessionSummary(ex, level, correct);
    const res = { exerciseId: ex.id, group: ex.group, level, correct, total: SESSION_LENGTH };
    const extra = onDone ? onDone(res) : null;
    const gained = extra && extra.gained;
    host.innerHTML = `<div class="ln-player"><div class="ln-player-top"><button type="button" class="ln-back" data-act="back">← Volver</button><h2>${esc(ex.title)}</h2></div>
      <div class="ln-stage ln-result">
        <div class="ln-stars" style="font-size:34px">${'★'.repeat(sm.stars)}${'☆'.repeat(3 - sm.stars)}</div>
        <div class="ln-big">${esc(sm.score)}</div>
        <h3 style="margin:0">${esc(sm.message)}</h3>
        <p class="ln-hint">${esc(sm.note)}</p>
        ${gained ? `<p class="ln-hint"><b>+${gained.xp} XP</b>${gained.reachedGoal ? ' · ¡Meta del día cumplida!' : ''}</p>` : ''}
        ${gained && gained.achievements && gained.achievements.length ? `<div class="ln-ach">${gained.achievements.map((a) => `<span title="${esc(a.desc)}">${UI_ICON.trophy}${esc(a.title)}</span>`).join('')}</div>` : ''}
        <div class="ln-actions"><button type="button" class="ln-btn" data-act="again">Otra vez</button>${sm.passed && level < ex.levels ? `<button type="button" class="ln-btn ln-btn--primary" data-act="nextlevel">Siguiente nivel: ${esc(ex.levelNames[level])}</button>` : ''}<button type="button" class="ln-btn" data-act="back">Volver</button></div>
      </div></div>`;
    answered = false; q = null;
  }

  // ── Ritmo ──
  async function startRhythm() {
    const rs = q.rhythm, tl = rhythmTimeline(rs);
    rh = { phase: 'running', taps: [], stage: 'Prepárate…', progress: null, inPlay: false };
    render();
    const pl = await playEvents(q.audio, { delay: 0.12 });
    if (disposed || !rh) return;
    // Tiempo del audio (ms): el mismo reloj para los golpes y para la línea.
    const t0 = pl.start;
    rh.start = t0;
    window.__lnStart = () => (rh ? rh.start : null);   // para las pruebas (cuándo empezó el audio)
    const ctx = audioCtx();
    const tick = () => {
      if (disposed || !rh || rh.phase !== 'running') return;
      const e = (ctx.currentTime - t0) * 1000;
      const lead = 100, beat = tl.beatMs, startBeat = rs.startBeat ?? 4;
      let stage, prog = null, inPlay = false;
      if (e < lead + 4 * beat) { stage = e <= 0 ? 'Prepárate…' : `Cuenta… ${Math.max(1, Math.min(4, Math.floor((e - lead) / beat) + 1))}`; }
      else if (e < tl.barStartMs) { stage = 'Escucha…'; prog = Math.max(0, Math.min(1, (e - lead - 4 * beat) / (rs.beats * beat))); }
      else { stage = startBeat > 4 ? '¡Ahora tú!' : '¡Ahora!'; prog = Math.max(0, Math.min(1, (e - tl.barStartMs) / (rs.beats * beat))); inPlay = true; }
      const changed = stage !== rh.stage;
      rh.stage = stage; rh.progress = prog; rh.inPlay = inPlay;
      if (changed) render(); else {
        const st = host.querySelector('[data-ref="rhstage"]'); if (st) st.textContent = stage;
        // La línea de lectura: se redibuja ~20 veces por segundo (no en cada cuadro).
        const nowMs = performance.now();
        if (prog != null && nowMs - (rh.lastPaint || 0) > 50) { rh.lastPaint = nowMs; render(); }
      }
      if (e >= tl.endMs) {
        rh.phase = 'done'; rh.progress = null;
        rh.res = scoreRhythmSpec(rs, rh.taps, level);
        finish(rh.res.ok);
        return;
      }
      rh.timer = requestAnimationFrame(tick);
    };
    rh.timer = requestAnimationFrame(tick);
  }
  function tapRhythm() {
    if (!rh || rh.phase !== 'running' || rh.start == null) return;
    rh.taps.push((audioCtx().currentTime - rh.start) * 1000);
    const b = host.querySelector('.ln-tap'); if (b) { b.classList.add('is-hit'); setTimeout(() => b.classList.remove('is-hit'), 90); }
  }

  // ── Cantar ──
  async function startSing() {
    const tracker = createSingTracker(q.sing.targetMidi, q.sing.toleranceCents);
    sing = { tracker, cents: null };
    render();
    try {
      sing.stop = await openMic((frame, sr) => {
        if (!sing) return;
        const hz = detectPitch(frame, sr);
        tracker.feed(hz);
        const c = hz > 0 ? centsFromTarget(hz, q.sing.targetPc) : null;
        sing.cents = c;
        const nd = host.querySelector('[data-ref="needle"]'); if (nd) nd.style.left = `${c == null ? 50 : Math.max(0, Math.min(100, 50 + c / 2))}%`;
        const hd = host.querySelector('[data-ref="hold"]'); if (hd) hd.style.width = `${Math.min(100, (tracker.streak / 18) * 100)}%`;
        const tx = host.querySelector('[data-ref="singtxt"]'); if (tx) tx.textContent = hz > 0 ? `${nm(Math.round(69 + 12 * Math.log2(hz / 440)))} · ${c > 0 ? '+' : ''}${Math.round(c)} cents` : 'Escuchando…';
        if (tracker.done) finish(true);
      });
      sing.timer = setTimeout(() => { if (sing && !answered) finish(false); }, SING_TIMEOUT_MS);
    } catch (e) {
      sing = null; render();
      window.showToast?.('No se pudo abrir el micrófono: revisa los permisos de Windows para LivePads.', 'error');
    }
  }
  function stopSing() { if (sing) { try { sing.stop && sing.stop(); } catch (_) {} clearTimeout(sing.timer); sing = null; } }

  // ── Eventos ──
  function onClick(e) {
    const t = e.target.closest('[data-act], [data-choice], [data-midi], [data-row]');
    if (!t) return;
    const act = t.dataset.act;
    if (act === 'back') { dispose(); onBack && onBack(); return; }
    if (act === 'again') { idx = 0; correct = 0; results = []; nextQ(); return; }
    if (act === 'nextlevel') { level = Math.min(ex.levels, level + 1); idx = 0; correct = 0; results = []; nextQ(); return; }
    if (!q) return;
    if (act === 'listen') { if (q.audio) playEvents(q.audio); return; }
    if (act === 'next') { advance(); return; }
    if (answered) return;
    if (t.dataset.choice != null) { picked = +t.dataset.choice; finish(checkChoice(q, picked)); return; }
    if (t.dataset.midi != null && q.kind === 'piano') {
      const m = +t.dataset.midi;
      playNote(ex.sound === 'guitar' || ex.sound === 'bass' ? ex.sound : 'piano', m);
      const r = pianoTap(q, taps, m);
      taps = r.taps;
      if (r.complete && q.piano.autoCheck) { finish(checkPiano(q, taps)); return; }
      render(); return;
    }
    if (act === 'undo') { taps.pop(); render(); return; }
    if (act === 'check') { finish(checkPiano(q, taps)); return; }
    if (t.dataset.row != null && q.kind === 'fret') {
      const row = +t.dataset.row, fret = +t.dataset.fret;
      fretPick = { row, fret };
      playNote(q.fretIn.strings === 4 ? 'bass' : 'guitar', q.fretIn.open[row] + fret);
      finish(checkFret(q, { row, fret }));
      return;
    }
    if (act === 'rh-start') { startRhythm(); return; }
    if (act === 'tap') { tapRhythm(); return; }
    if (act === 'sing') { startSing(); return; }
    if (act === 'sing-stop') { stopSing(); render(); }
  }
  function onPointerDown(e) { if (e.target.closest('[data-act="tap"]')) { e.preventDefault(); tapRhythm(); } }
  function onKey(e) {
    if (disposed || !host.isConnected || host.closest('.hidden')) return;
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    if (e.code === 'Space' && rh && rh.phase === 'running') { e.preventDefault(); tapRhythm(); return; }
    if (!q) return;
    if (e.key === 'Enter' && answered) { e.preventDefault(); advance(); return; }
    if ((e.key === 'r' || e.key === 'R') && q.audio && q.kind !== 'rhythm') { e.preventDefault(); playEvents(q.audio); return; }
    if (!answered && q.kind === 'choice' && /^[1-9]$/.test(e.key)) { const i = +e.key - 1; const n = (q.choiceRhythms || q.choices).length; if (i < n) { e.preventDefault(); picked = i; finish(checkChoice(q, i)); } }
  }
  host.addEventListener('click', onClick);
  host.addEventListener('pointerdown', onPointerDown);
  document.addEventListener('keydown', onKey, true);
  function dispose() {
    if (disposed) return;
    disposed = true; stopAll(); stopSing();
    if (rh && rh.timer) cancelAnimationFrame(rh.timer);
    host.removeEventListener('click', onClick);
    host.removeEventListener('pointerdown', onPointerDown);
    document.removeEventListener('keydown', onKey, true);
  }
  nextQ();
  return dispose;
}
