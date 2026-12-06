import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXERCISES, GROUPS, ROLES, QKIND, makeRng, shuffle, exerciseById, exercisesFor, rhythmOnsets, INTERVAL_NAMES, setLatinNames,
} from '../src/js/learn/exerciseBank.js';
import {
  checkChoice, checkPiano, pianoTap, pianoFeedback, checkFret, scoreRhythm, scoreRhythmSpec, rhythmTimeline,
  createSingTracker, detectPitch, noteName, noteLabel, centsFromTarget,
} from '../src/js/learn/answerCheck.js';
import { nextQuestion, createHistory, SESSION_LENGTH, UNLOCK_SCORE, starsFor, sessionSummary, questionSignature } from '../src/js/learn/session.js';
import {
  recordSession, rankOf, nextRank, RANKS, ACHIEVEMENTS, DAILY_GOAL_XP, weekKey, weekXp, weeklyPayload, streak, bestStreak, isUnlocked, xpOf, dayKey, musicianLevel, levelStart,
} from '../src/js/learn/progressStore.js';

const gen = (id, level, seed = 7) => exerciseById(id).gen(makeRng(seed), level);
const many = (id, level, n = 200, seed = 11) => {
  const rng = makeRng(seed);
  return Array.from({ length: n }, () => exerciseById(id).gen(rng, level));
};
const ivBySemis = Object.fromEntries(Object.entries(INTERVAL_NAMES).map(([k, v]) => [v, Number(k)]));

// ── Catálogo ─────────────────────────────────────────────────────────────────
test('catálogo: 49 ejercicios con ids únicos y metadatos válidos', () => {
  assert.equal(EXERCISES.length, 49);
  assert.equal(new Set(EXERCISES.map((e) => e.id)).size, 49);
  assert.equal(GROUPS.length, 8);
  assert.equal(ROLES.length, 7);
  const groupIds = new Set(GROUPS.map((g) => g.id));
  for (const e of EXERCISES) {
    assert.ok(groupIds.has(e.group), e.id);
    assert.ok(e.levels >= 2 && e.levels === e.levelNames.length, e.id);
    assert.ok(['piano', 'guitar', 'bass', 'drums'].includes(e.sound), e.id);
    assert.ok(typeof e.icon === 'string' && e.icon.length > 0, e.id);
  }
  assert.equal(EXERCISES.filter((e) => e.isNew).length, 11);
  assert.equal(exercisesFor('Bajo').every((e) => e.roles.includes('Bajo')), true);
  assert.equal(exercisesFor(null).length, 49);
});

test('todos los ejercicios × niveles generan 30 preguntas válidas con semilla fija', () => {
  for (const latin of [false, true]) {
    setLatinNames(latin);
    for (const e of EXERCISES) {
      for (let lv = 1; lv <= e.levels; lv++) {
        const rng = makeRng(1234 + lv);
        for (let i = 0; i < 30; i++) {
          const q = e.gen(rng, lv);
          const where = `${e.id} nivel ${lv} #${i}`;
          assert.ok(Object.values(QKIND).includes(q.kind), where);
          assert.ok(typeof q.prompt === 'string' && q.prompt.length > 0, where);
          assert.ok(typeof q.explanation === 'string' && q.explanation.length > 0, where);
          assert.ok(!/undefined|NaN|null/.test(q.prompt + q.explanation + (q.tag ?? '') + q.choices.join()), `${where}: ${q.prompt} / ${q.explanation}`);
          if (q.kind === 'choice') {
            assert.ok(q.choices.length >= 2, where);
            assert.equal(new Set(q.choices).size, q.choices.length, `${where}: ${q.choices}`);
            assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices.length, where);
          }
          if (q.kind === 'piano') {
            assert.ok(q.piano.answer.length > 0 && q.piano.low < q.piano.high, where);
            assert.ok(q.piano.answer.every((pc) => pc >= 0 && pc < 12), where);
          }
          if (q.kind === 'fret') assert.ok(checkFret(q, { string: q.fretIn.targetRow, fret: q.fretIn.firstFret }), where);
          if (q.kind === 'rhythm') assert.ok(q.rhythm.slots.length >= 3 && q.audio.events.length > 0, where);
          if (q.kind === 'sing') assert.equal(((q.sing.targetMidi % 12) + 12) % 12, q.sing.targetPc, where);
          for (const a of [q.audio, q.revealAudio]) {
            if (!a) continue;
            assert.ok(a.duration > 0 && a.events.length > 0, where);
            for (const ev of a.events) {
              assert.ok(Number.isFinite(ev.t) && ev.t >= 0 && ev.t < a.duration, `${where} t=${ev.t}`);
              assert.ok(['piano', 'guitar', 'bass', 'drum', 'noise'].includes(ev.inst), where);
              if (ev.inst === 'drum') assert.ok(['kick', 'snare', 'hihat', 'stick', 'click', 'clickAccent'].includes(ev.drum), where);
              else if (ev.inst === 'noise') assert.ok(ev.hz > 0 && ev.dur > 0, where);
              else assert.ok(Number.isFinite(ev.note) && ev.dur > 0 && ev.vel > 0, where);
            }
          }
        }
      }
    }
  }
  setLatinNames(false);
});

test('mismo seed → mismas preguntas (RNG determinista)', () => {
  assert.deepEqual(gen('acordes', 3, 42), gen('acordes', 3, 42));
  const r = makeRng(5);
  for (let i = 0; i < 1000; i++) {
    const n = r.nextInt(7);
    assert.ok(n >= 0 && n < 7 && Number.isInteger(n));
  }
  assert.deepEqual(shuffle([1, 2, 3, 4, 5], makeRng(3)).sort(), [1, 2, 3, 4, 5]);
  assert.throws(() => makeRng(1).nextInt(0));
});

// ── Comprobaciones puntuales vs la semántica de Dart ─────────────────────────
test('intervalos: la respuesta coincide con la distancia en semitonos del audio y el pentagrama', () => {
  for (const lv of [1, 4, 5, 6]) {
    for (const q of many('intervalos', lv)) {
      const semis = ivBySemis[q.choices[q.answer]];
      const notes = q.audio.events.map((e) => e.note);
      assert.equal(Math.abs(notes[1] - notes[0]), semis);
      assert.equal(Math.abs(q.staff[1] - q.staff[0]), semis);
      assert.ok(q.explanation.endsWith(`${semis} semitonos`));
      if (lv === 1) assert.ok(q.choices.length <= 4 && [3, 4, 7, 12].includes(semis));
      if (lv === 5) assert.equal(q.tag, 'Baja ↓');
    }
  }
  // Armonías: suenan juntas
  const h = gen('armonias', 2);
  assert.equal(h.audio.events[0].t, h.audio.events[1].t);
  assert.equal(h.staffChord, true);
});

test('acordes: la calidad correcta corresponde a las notas que suenan', () => {
  const Q = { 'Mayor': [0, 4, 7], 'Menor': [0, 3, 7], 'Disminuido': [0, 3, 6], 'Aumentado': [0, 4, 8], 'Sus4': [0, 5, 7], 'Séptima (dominante)': [0, 4, 7, 10], 'Mayor 7': [0, 4, 7, 11], 'Menor 7': [0, 3, 7, 10] };
  for (const lv of [1, 2, 3, 4]) {
    for (const q of many('acordes', lv)) {
      const name = q.choices[q.answer];
      const notes = q.audio.events.map((e) => e.note);
      assert.deepEqual(notes.map((n) => n - notes[0]), Q[name], name);
      // vel = 0.6 / √n (chord de _Mix)
      assert.ok(Math.abs(q.audio.events[0].vel - 0.6 / Math.sqrt(notes.length)) < 1e-9);
      if (lv === 1) assert.ok(['Mayor', 'Menor'].includes(name));
    }
  }
  // Nivel 5: puede venir invertido pero las clases de altura son las de la calidad
  for (const q of many('acordes', 5)) {
    const name = q.choices[q.answer];
    const pcs = new Set(q.audio.events.map((e) => e.note % 12));
    assert.deepEqual([...pcs].sort((a, b) => a - b), Q[name].map((x) => (x + q.root) % 12).sort((a, b) => a - b));
  }
});

test('armaduras: número de sostenidos/bemoles y relativa menor', () => {
  const sharps = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 };
  const flats = { F: 1, Bb: 2, Eb: 3, Ab: 4, Db: 5 };
  for (const q of many('armaduras', 1)) {
    const key = q.prompt.match(/tiene (\S+) mayor/)[1];
    assert.equal(q.choices[q.answer], String(sharps[key]));
    assert.deepEqual(q.choices, [...q.choices].sort());
  }
  for (const q of many('armaduras', 2)) {
    const key = q.prompt.match(/tiene (\S+) mayor/)[1];
    assert.equal(q.choices[q.answer], String(flats[key]));
  }
  const rel = { C: 'Am', G: 'Em', D: 'Bm', A: 'F#m', E: 'C#m', B: 'G#m', F: 'Dm', Bb: 'Gm', Eb: 'Cm', Ab: 'Fm', Db: 'Bbm' };
  for (const q of many('armaduras', 3)) {
    const key = q.prompt.match(/relativa menor de (\S+)\?/)[1];
    assert.equal(q.choices[q.answer], rel[key]);
  }
  setLatinNames(true);
  const q = gen('armaduras', 1, 3);
  assert.match(q.prompt, /tiene (Do|Sol|Re|La|Mi|Si) mayor/);
  setLatinNames(false);
  const e = many('armaduras', 1).find((x) => x.choices[x.answer] === '3');
  assert.equal(e.explanation, 'A mayor: 3 (F#, C#, G#)');
});

test('cejilla: forma + trastes = acorde que suena', () => {
  const shapes = { C: [0, ''], D: [2, ''], E: [4, ''], G: [7, ''], A: [9, ''], Am: [9, 'm'], Em: [4, 'm'], Dm: [2, 'm'] };
  for (const lv of [1, 2, 3]) {
    for (const q of many('capo', lv)) {
      const [, shape, capo] = q.explanation.match(/^(\S+) \+ (\d+) trastes/);
      const [pc, suffix] = shapes[shape];
      assert.equal(q.choices[q.answer], `${noteName(pc + Number(capo))}${suffix}`);
      assert.equal(q.fret.capo, Number(capo));
      if (lv === 1) assert.ok(Number(capo) <= 4 && ['C', 'D', 'E', 'G', 'A'].includes(shape));
      // Rasgueo de guitarra: 5 notas separadas 35 ms
      const ev = q.revealAudio.events;
      assert.equal(ev.length, 5);
      assert.ok(ev.every((x) => x.inst === 'guitar'));
      assert.ok(Math.abs(ev[1].t - ev[0].t - 0.035) < 1e-9);
      assert.equal(ev[0].note % 12, (pc + Number(capo)) % 12);
    }
  }
  assert.equal(gen('capo', 1).audio, null);
});

test('transposición: grados y cambios de tono', () => {
  const deg = { I: 0, ii: 2, iii: 4, IV: 5, V: 7, vi: 9 };
  for (const lv of [1, 2]) {
    for (const q of many('transposicion', lv)) {
      const [, key, d] = q.prompt.match(/^En (\S+), ¿cuál es el (\S+)\?$/);
      const kpc = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].indexOf(key);
      const minor = ['ii', 'iii', 'vi'].includes(d);
      assert.equal(q.choices[q.answer], `${noteName(kpc + deg[d])}${minor ? 'm' : ''}`);
      if (lv === 1) assert.ok(['I', 'IV', 'V'].includes(d));
    }
  }
  for (const q of many('transposicion', 3)) {
    const [, key, dir, n] = q.prompt.match(/^(\S+) (↑|↓) (\d+) semitonos? = \?$/);
    const kpc = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].indexOf(key);
    const shift = (dir === '↑' ? 1 : -1) * Number(n);
    assert.equal(q.choices[q.answer], noteName(kpc + shift));
    assert.ok(q.root >= 0 && q.root < 12);
    assert.ok(q.pcs.every((p) => p >= 0 && p < 12));
  }
});

test('afinación: la 2ª nota va desplazada los cents del nivel', () => {
  for (const q of many('afinacion', 3)) {
    const [a, b] = q.audio.events.map((e) => e.note);
    const cents = Math.round((b - a) * 100);
    const ans = q.choices[q.answer];
    if (ans === 'Afinada ✓') assert.equal(cents, 0);
    else assert.equal(cents, ans === 'Alta ↑' ? 25 : -25);
  }
});

test('frecuencias: ruido filtrado y etiquetas como en Dart («1,0 kHz»)', () => {
  const qs = many('frecuencias', 1, 300);
  const labels = new Set(qs.map((q) => q.choices[q.answer]));
  assert.deepEqual([...labels].sort(), ['1,6 kHz', '100 Hz', '400 Hz', '6,3 kHz'].sort());
  for (const q of qs) {
    assert.equal(q.audio.events[0].inst, 'noise');
    assert.equal(q.audio.events[0].hz, q.hz);
    assert.equal(q.audio.events[0].q, 5);
  }
  const lv4 = many('frecuencias', 4, 300).map((q) => q.choices).flat();
  assert.ok(lv4.includes('1,0 kHz') || lv4.includes('2,0 kHz'));
});

test('ritmo: compás de 16 semicorcheas, audio de cuenta y rejilla', () => {
  for (let lv = 1; lv <= 6; lv++) {
    for (const q of many('lectura-ritmica', lv, 60)) {
      assert.equal(q.notation.reduce((a, e) => a + e.dur, 0), 16);
      assert.deepEqual(q.rhythm.slots, rhythmOnsets(q.notation));
      const clicks = q.audio.events.filter((e) => e.drum === 'click' || e.drum === 'clickAccent');
      assert.equal(clicks.length, 4);
      assert.equal(clicks[0].drum, 'clickAccent');
      assert.ok(Math.abs(clicks[1].t - clicks[0].t - 60 / q.rhythm.bpm) < 1e-9);
    }
  }
  const imit = gen('imitacion-ritmica', 3);
  assert.equal(imit.rhythm.startBeat, 8);
  assert.equal(imit.rhythm.hidden, true);
  assert.equal(imit.audio.events.filter((e) => e.drum === 'snare').length, imit.rhythm.slots.length);
  const tap = many('ritmo-tap', 1, 30);
  assert.ok(tap.every((q) => q.rhythm.subdiv === 1 || q.rhythm.subdiv === 4));
  const dict = many('dictado-ritmico', 2, 30);
  for (const q of dict) assert.equal(q.choiceRhythms.length, q.choices.length);
});

test('dictado y escalas: respuestas ordenadas en el teclado', () => {
  for (const q of many('dictado', 2, 50)) {
    assert.equal(q.piano.ordered, true);
    assert.equal(q.piano.answer.length, 4);
    assert.ok(checkPiano(q, q.staff));
  }
  for (const q of many('escalas', 1, 50)) {
    assert.equal(q.piano.answer.length, 7);
    assert.ok(checkPiano(q, q.staff.slice(0, 7)));
    assert.ok(!checkPiano(q, [...q.staff.slice(0, 7)].reverse()));
  }
  for (const q of many('construir-intervalo', 4, 50)) assert.ok(checkPiano(q, [q.staff[1]]));
});

// ── Comprobadores ────────────────────────────────────────────────────────────
test('checkChoice', () => {
  const q = gen('intervalos', 1);
  assert.ok(checkChoice(q, q.answer));
  assert.ok(!checkChoice(q, (q.answer + 1) % q.choices.length));
});

test('checkPiano: ordenado vs conjunto, cualquier octava', () => {
  const ordered = { piano: { low: 60, high: 76, answer: [0, 4, 7], ordered: true, autoCheck: true } };
  assert.ok(checkPiano(ordered, [60, 64, 67]));
  assert.ok(checkPiano(ordered, [72, 64, 67]));
  assert.ok(!checkPiano(ordered, [64, 60, 67]));
  assert.ok(!checkPiano(ordered, [60, 64]));
  const set = { piano: { low: 60, high: 79, answer: [0, 4, 7], ordered: false, autoCheck: false } };
  assert.ok(checkPiano(set, [67, 60, 76]));
  assert.ok(!checkPiano(set, [60, 72, 67]));
  assert.ok(!checkPiano(set, [60, 64]));
  assert.ok(!checkPiano(set, [60, 64, 67, 71]));
  // Pulsaciones como en Dart
  let st = pianoTap(set, [], 60);
  st = pianoTap(set, st.taps, 64);
  st = pianoTap(set, st.taps, 72); // misma clase que 60 → la quita
  assert.deepEqual(st.taps, [64]);
  st = pianoTap(set, st.taps, 67);
  st = pianoTap(set, st.taps, 60);
  assert.deepEqual(st.taps, [64, 67, 60]);
  assert.equal(st.complete, false); // autoCheck: false → botón «Comprobar»
  const single = { piano: { low: 60, high: 72, answer: [5], ordered: false, autoCheck: true } };
  st = pianoTap(single, [62], 65);
  assert.deepEqual(st.taps, [65]);
  assert.equal(st.complete, true);
  st = pianoTap(ordered, [60, 64, 67], 69);
  assert.deepEqual(st.taps, [60, 64, 67]);
  assert.deepEqual(pianoFeedback(ordered, [60, 65]), { 60: 'good', 64: 'missing', 65: 'bad', 67: 'missing' });
});

test('checkFret: cuerda pedida y nota en cualquier traste de esa cuerda', () => {
  const q = { fretIn: { open: [64, 59, 55, 50, 45, 40], targetRow: 5, targetPc: 7 } }; // Sol en la 6ª
  assert.ok(checkFret(q, { string: 5, fret: 3 }));
  assert.ok(checkFret(q, { string: 5, fret: 15 }));
  assert.ok(!checkFret(q, { string: 4, fret: 10 })); // Sol en la 5ª no vale
  assert.ok(!checkFret(q, { string: 5, fret: 4 }));
  for (const qq of many('encuentra-traste', 4, 50)) {
    const f = qq.fretIn;
    assert.ok(checkFret(qq, { string: f.targetRow, fret: f.firstFret + 12 }));
    assert.ok(!checkFret(qq, { string: f.targetRow, fret: f.firstFret + 1 }));
  }
});

test('scoreRhythm: calibración con la cuenta y reglas para pasar', () => {
  const spec = { bpm: 60, beats: 4, subdiv: 1, slots: [0, 1, 2, 3], toleranceMs: 100, startBeat: 4 };
  const tl = rhythmTimeline(spec);
  assert.deepEqual(tl.clicksMs, [100, 1100, 2100, 3100]);
  assert.deepEqual(tl.slotMs, [4100, 5100, 6100, 7100]);
  // Sin golpes en la cuenta: latencia por defecto 45 ms
  let r = scoreRhythmSpec(spec, tl.slotMs.map((t) => t + 45), 1);
  assert.equal(r.offsetMs, 45);
  assert.equal(r.hits, 4);
  assert.ok(r.ok);
  // Golpes 150 ms tarde: sin cuenta fallan (150 − 45 = 105 > 100)…
  r = scoreRhythmSpec(spec, tl.slotMs.map((t) => t + 150), 1);
  assert.equal(r.hits, 0);
  // …pero si en la cuenta también golpeó 150 ms tarde, se calibra (mediana) y aciertan
  const late = [...tl.clicksMs.map((t) => t + 150), ...tl.slotMs.map((t) => t + 150)];
  r = scoreRhythmSpec(spec, late, 1);
  assert.equal(r.offsetMs, 150);
  assert.equal(r.hits, 4);
  assert.deepEqual(r.hitSlots, [0, 1, 2, 3]);
  // Mediana (superior) de los desfases de la cuenta, acotada a 320
  r = scoreRhythm([], [], { countInTapsMs: [10, 30, 50, 400] });
  assert.equal(r.offsetMs, 50);
  r = scoreRhythm([], [], { countInTapsMs: [400, 500] });
  assert.equal(r.offsetMs, 320);
  r = scoreRhythm([], [], { countInTapsMs: [80] }); // con un solo desfase no se calibra
  assert.equal(r.offsetMs, 45);
  // Reglas: nivel 1–2 → 0 fallos y ≤ 1 extra; nivel 3+ → ≤ 1 fallo y ≤ 1 extra
  const oneMiss = tl.slotMs.slice(0, 3).map((t) => t + 45);
  assert.equal(scoreRhythmSpec(spec, oneMiss, 2).ok, false);
  assert.equal(scoreRhythmSpec(spec, oneMiss, 3).ok, true);
  const oneExtra = [...tl.slotMs.map((t) => t + 45), 4600 + 45];
  assert.equal(scoreRhythmSpec(spec, oneExtra, 1).ok, true);
  assert.equal(scoreRhythmSpec(spec, oneExtra, 1).extras, 1);
  const twoExtra = [...oneExtra, 5600 + 45];
  assert.equal(scoreRhythmSpec(spec, twoExtra, 4).ok, false);
  // Golpes fuera de la ventana del compás no cuentan como extra
  assert.equal(scoreRhythmSpec(spec, [...tl.slotMs.map((t) => t + 45), 9500], 1).extras, 0);
});

test('createSingTracker: 18 lecturas seguidas en cualquier octava', () => {
  const t = createSingTracker(57, 35); // La
  for (let i = 0; i < 17; i++) t.feed(220 * 2 ** (10 / 1200)); // La3 +10 cents
  assert.equal(t.done, false);
  t.feed(880);
  assert.equal(t.done, true);
  t.reset();
  for (let i = 0; i < 10; i++) t.feed(440);
  t.feed(-1); // silencio → reinicia
  assert.equal(t.streak, 0);
  for (let i = 0; i < 10; i++) t.feed(440);
  t.feed(440 * 2 ** (50 / 1200)); // fuera de tolerancia
  assert.equal(t.streak, 0);
  t.feed(1760 * 2); // > 1500 Hz se trata como silencio
  assert.equal(t.streak, 0);
  assert.ok(Math.abs(centsFromTarget(440 * 2 ** (20 / 1200), 9) - 20) < 1e-6);
  assert.ok(Math.abs(centsFromTarget(440, 10) + 100) < 1e-6);
});

test('detectPitch: seno de 220 y 440 Hz, silencio = −1', () => {
  const sr = 44100;
  for (const f of [110, 220, 440]) {
    const buf = new Float32Array(2048);
    for (let i = 0; i < buf.length; i++) buf[i] = 0.5 * Math.sin((2 * Math.PI * f * i) / sr);
    const hz = detectPitch(buf, sr);
    assert.ok(Math.abs(1200 * Math.log2(hz / f)) < 10, `${f} → ${hz}`);
  }
  assert.equal(detectPitch(new Float32Array(2048), sr), -1);
});

test('noteName / noteLabel', () => {
  assert.equal(noteName(61, false), 'C#');
  assert.equal(noteName(61, true), 'Do#');
  assert.equal(noteName(-1, false), 'B');
  assert.equal(noteLabel(9, false), 'La (A)');
  assert.equal(noteLabel(9, true), 'La');
});

// ── Sesión ───────────────────────────────────────────────────────────────────
test('sesión: sin repetir pregunta ni respuesta seguidas', () => {
  assert.equal(SESSION_LENGTH, 10);
  assert.equal(UNLOCK_SCORE, 8);
  for (const id of ['intervalos', 'acordes', 'agudo-grave', 'cifrado', 'notas-piano']) {
    const ex = exerciseById(id);
    const rng = makeRng(99);
    let h = createHistory();
    let prev = null;
    let prevAns = [];
    for (let i = 0; i < SESSION_LENGTH; i++) {
      const res = nextQuestion(ex, 1, h, rng);
      assert.ok(res.question, id);
      const q = res.question;
      if (prev) assert.notEqual(questionSignature(q), questionSignature(prev));
      const ans = q.choices[q.answer] ?? '';
      if (ans && q.choices.length >= 4) assert.notEqual(ans, prevAns.at(-1), id);
      if (ans && q.choices.length < 4) assert.ok(!(ans === prevAns.at(-1) && ans === prevAns.at(-2)), id);
      prev = q;
      prevAns.push(ans);
      h = res.history;
      assert.ok(h.recentSigs.length <= 5);
    }
  }
  const broken = { gen: () => { throw new Error('boom'); } };
  const res = nextQuestion(broken, 1, createHistory(), makeRng(1));
  assert.equal(res.question, null);
  assert.match(res.error, /boom/);
});

test('estrellas y resumen', () => {
  assert.deepEqual([10, 9, 8, 7, 5, 4, 0].map(starsFor), [3, 2, 2, 1, 1, 0, 0]);
  const ex = exerciseById('inversiones');
  assert.equal(sessionSummary(ex, 1, 8).note, 'Desbloqueaste: Mayores y menores');
  assert.equal(sessionSummary(ex, 3, 10).message, '¡Perfecto!');
  assert.equal(sessionSummary(ex, 3, 9).note, '¡Completaste todos los niveles!');
  assert.equal(sessionSummary(ex, 1, 3).note, 'Acierta 8 para pasar al siguiente nivel');
});

// ── Progreso ─────────────────────────────────────────────────────────────────
test('XP: 10 por acierto, +20 perfecta, +15 al desbloquear; meta diaria', () => {
  let { state, gained } = recordSession({}, { exerciseId: 'intervalos', group: 'oido', level: 1, correct: 6, total: 10 }, '2026-11-30');
  assert.equal(gained.xp, 60);
  assert.equal(gained.reachedGoal, true);
  assert.equal(state.xp, 60);
  assert.equal(state.ex.intervalos.l1.best, 6);
  assert.deepEqual(gained.achievements.map((a) => a.id), ['primera', 'meta']);
  ({ state, gained } = recordSession(state, { exerciseId: 'intervalos', group: 'oido', level: 1, correct: 8, total: 10 }, '2026-11-30'));
  assert.equal(gained.xp, 80 + 15);
  assert.equal(gained.unlockedLevel, true);
  assert.equal(gained.reachedGoal, false);
  assert.ok(isUnlocked(state, 'intervalos', 2));
  ({ state, gained } = recordSession(state, { exerciseId: 'intervalos', group: 'oido', level: 1, correct: 10, total: 10 }, '2026-11-30'));
  assert.equal(gained.xp, 100 + 20); // ya estaba desbloqueado: sin +15
  assert.ok(gained.achievements.some((a) => a.id === 'perfecto'));
  assert.ok(gained.achievements.some((a) => a.id === 'maraton'));
  assert.equal(state.sessDays['2026-11-30'], 3);
  assert.equal(state.sessions, 3);
  assert.equal(state.perfect, 1);
  assert.equal(state.correct, 24);
  assert.equal(state.total, 30);
  assert.equal(state.ex.intervalos.l1.plays, 3);
  // Último nivel: no hay desbloqueo
  ({ gained } = recordSession({}, { exerciseId: 'inversiones', level: 3, correct: 9, total: 10 }, '2026-11-30'));
  assert.equal(gained.unlockedLevel, false);
  // Estado legado sin xp: correct × 10
  assert.equal(xpOf({ correct: 7 }), 70);
});

test('rangos', () => {
  assert.equal(RANKS.length, 6);
  assert.equal(rankOf(0).name, 'Bronce');
  assert.equal(rankOf(499).name, 'Bronce');
  assert.equal(rankOf(500).name, 'Plata');
  assert.equal(rankOf(1500).name, 'Oro');
  assert.equal(rankOf(3500).name, 'Platino');
  assert.equal(rankOf(7000).name, 'Diamante');
  assert.equal(rankOf(12000).name, 'Leyenda');
  assert.equal(nextRank(600).name, 'Oro');
  assert.equal(nextRank(20000), null);
});

test('racha, retención y logros de racha', () => {
  let s = {};
  for (const d of ['2026-11-26', '2026-11-27', '2026-11-28']) s = recordSession(s, { exerciseId: 'tempo', group: 'ritmo', level: 1, correct: 2, total: 10 }, d).state;
  assert.equal(streak(s, '2026-11-28'), 3);
  assert.equal(streak(s, '2026-11-29'), 3); // ayer cuenta
  assert.equal(streak(s, '2026-11-30'), 0);
  assert.equal(bestStreak(s, '2026-11-30'), 3);
  assert.ok('racha3' in s.ach);
  // Cruce de mes y año
  s = {};
  for (const d of ['2026-12-30', '2026-12-31', '2027-01-01']) s = recordSession(s, { exerciseId: 'tempo', level: 1, correct: 1, total: 10 }, d).state;
  assert.equal(streak(s, '2027-01-01'), 3);
  // Retención: 60 días de XP, 120 días de práctica, sessDays solo hoy
  s = { days: Array.from({ length: 130 }, (_, i) => `d${String(i).padStart(3, '0')}`), xpDays: Object.fromEntries(Array.from({ length: 70 }, (_, i) => [`2026-01-${String(i).padStart(2, '0')}`, 1])), sessDays: { '2026-11-01': 4 } };
  s = recordSession(s, { exerciseId: 'tempo', level: 1, correct: 1, total: 10 }, '2026-11-30').state;
  assert.equal(s.days.length, 120);
  assert.equal(s.days.at(-1), '2026-11-30');
  assert.equal(Object.keys(s.xpDays).length, 60);
  assert.ok('2026-11-30' in s.xpDays);
  assert.deepEqual(s.sessDays, { '2026-11-30': 1 });
});

test('logros: 17 con textos de Dart; todoterreno, maestro, voz', () => {
  assert.equal(ACHIEVEMENTS.length, 17);
  assert.equal(ACHIEVEMENTS.find((a) => a.id === 'meta').desc, `Llega a la meta diaria de ${DAILY_GOAL_XP} XP`);
  assert.equal(ACHIEVEMENTS.find((a) => a.id === 'todoterreno').desc, 'Practica todos los temas (8)');
  assert.equal(ACHIEVEMENTS.find((a) => a.id === 'oro').desc, 'Llega a 1500 XP');
  let s = {};
  for (const g of GROUPS) s = recordSession(s, { exerciseId: `x-${g.id}`, group: g.id, level: 1, correct: 1, total: 10 }, '2026-11-30').state;
  assert.ok('todoterreno' in s.ach);
  const r = recordSession(s, { exerciseId: 'cuerdas-bajo', level: 1, correct: 8, total: 10 }, '2026-11-30');
  assert.ok(!r.gained.achievements.some((a) => a.id === 'maestro'));
  const r2 = recordSession(r.state, { exerciseId: 'cuerdas-bajo', level: 2, correct: 9, total: 10 }, '2026-11-30');
  assert.ok(r2.gained.achievements.some((a) => a.id === 'maestro'));
  let v = {};
  for (let i = 0; i < 5; i++) v = recordSession(v, { exerciseId: 'canta-nota', group: 'voz', level: 1, correct: 1, total: 10 }, '2026-11-30').state;
  assert.ok('voz' in v.ach);
  // Un logro ya obtenido no se repite ni cambia de fecha
  const again = recordSession(v, { exerciseId: 'canta-nota', group: 'voz', level: 1, correct: 1, total: 10 }, '2026-12-01');
  assert.ok(!again.gained.achievements.some((a) => a.id === 'voz'));
  assert.equal(again.state.ach.voz, '2026-11-30');
});

test('semana del ranking: lunes y XP semanal', () => {
  assert.equal(weekKey('2026-11-30'), '2026-11-30'); // lunes
  assert.equal(weekKey('2026-12-06'), '2026-11-30'); // domingo
  assert.equal(weekKey('2026-12-07'), '2026-12-07');
  assert.equal(weekKey('2027-01-01'), '2026-12-28');
  assert.equal(weekKey(new Date(2026, 11, 3, 23, 30)), '2026-11-30');
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
  const s = { xp: 900, xpDays: { '2026-11-29': 40, '2026-11-30': 50, '2026-12-02': 30, '2026-12-06': 5, '2026-12-07': 99 }, days: ['2026-12-01', '2026-12-02'] };
  assert.equal(weekXp(s, '2026-12-03'), 85);
  assert.deepEqual(weeklyPayload(s, '2026-12-03'), { week: '2026-11-30', weekXp: 85, xp: 900, streak: 2 });
});

test('nivel de músico: escalones crecientes y lo que falta para el siguiente', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(levelStart), [0, 100, 300, 600, 1000]);
  assert.equal(musicianLevel(0).level, 1);
  assert.equal(musicianLevel(99).level, 1);
  assert.equal(musicianLevel(100).level, 2);
  const m = musicianLevel(450);
  assert.equal(m.level, 3); assert.equal(m.toNext, 150); assert.equal(m.xpForNext, 300); assert.ok(Math.abs(m.pct - 0.5) < 1e-9);
  assert.equal(musicianLevel(-5).level, 1);
  // La sesión recuerda lo último practicado.
  const r = recordSession({}, { exerciseId: 'intervalos', group: 'oido', level: 2, correct: 7, total: 10 }, new Date(2026, 11, 5));
  assert.deepEqual(r.state.last, { ex: 'intervalos', level: 2, day: '2026-12-05' });
});
