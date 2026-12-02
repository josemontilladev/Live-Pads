import { test } from 'node:test';
import assert from 'node:assert/strict';

import { COURSES, LESSON_EXTRAS, EMPTY_EXTRA, youtubeId, extrasFor } from '../src/js/learn/data/courses.js';
import { ICOURSES, icourseLessons } from '../src/js/learn/data/icourses.js';
import { HARMONIC_FIELD, chordsInKey, relativeMinor, CHECKLISTS, VERSE_GUIDE, verseOfWeek } from '../src/js/learn/data/guides.js';
import { LIBRARY, RES_KINDS, RES_CATEGORIES, channelsFrom, playlistId } from '../src/js/learn/data/resources.js';
import { PATHS, TOPICS, COURSE_TOPICS } from '../src/js/learn/data/paths.js';
import { exerciseById } from '../src/js/learn/exerciseBank.js';

const text = COURSES.filter((c) => c.kind === 'text');
const video = COURSES.filter((c) => c.kind === 'video');
const lessonsOf = (cs) => cs.flatMap((c) => c.lessons);

test('courses: counts and order (videos first, like kAllCourseTemplates)', () => {
  assert.equal(text.length, 20);
  assert.equal(lessonsOf(text).length, 95);
  assert.equal(video.length, 12);
  assert.equal(lessonsOf(video).length, 101);
  assert.equal(COURSES.length, 32);
  assert.deepEqual(COURSES.map((c) => c.kind), [...Array(12).fill('video'), ...Array(20).fill('text')]);
  assert.equal(COURSES[0].id, 'v-teoria');
  assert.equal(COURSES[10].id, 'v-lectura');
  assert.equal(COURSES[11].id, 'v-biblioteca');
  assert.equal(COURSES[12].id, 'voz-calentamiento');
  assert.equal(new Set(COURSES.map((c) => c.id)).size, COURSES.length);
});

test('courses: every course and lesson is complete', () => {
  for (const c of COURSES) {
    for (const k of ['id', 'title', 'description', 'category', 'level', 'audience']) {
      assert.equal(typeof c[k], 'string', `${c.id}.${k}`);
      assert.ok(c[k].length > 0, `${c.id}.${k}`);
    }
    assert.ok(c.lessons.length > 0, c.id);
    for (const l of c.lessons) {
      assert.ok(typeof l.title === 'string' && l.title.trim(), `${c.id}: lesson without title`);
      assert.ok(typeof l.content === 'string' && l.content.trim(), `${c.id}/${l.title}: no content`);
      if (l.minutes != null) assert.ok(Number.isInteger(l.minutes) && l.minutes > 0);
    }
  }
  // markers kept raw (not rendered)
  assert.ok(lessonsOf(text).some((l) => /\[bpm:\d+\]/.test(l.content)));
  assert.ok(lessonsOf(video).some((l) => /\[enlace:[^|\]]+\|[^\]]+\]/.test(l.content)));
});

test('courses: video URLs are YouTube and have extras', () => {
  const withVideo = COURSES.flatMap((c) => c.lessons.filter((l) => l.video).map((l) => [c, l]));
  assert.equal(withVideo.length, 95);
  for (const [c, l] of withVideo) {
    assert.equal(c.kind, 'video');
    assert.match(l.video, /^https:\/\/www\.youtube\.com\/watch\?v=/);
    const id = youtubeId(l.video);
    assert.ok(id, l.video);
    assert.ok(LESSON_EXTRAS[id], `no extras for ${id} (${l.title})`);
    assert.equal(extrasFor(l), LESSON_EXTRAS[id]);
  }
  // every extra belongs to some lesson
  const ids = new Set(withVideo.map(([, l]) => youtubeId(l.video)));
  for (const id of Object.keys(LESSON_EXTRAS)) assert.ok(ids.has(id), id);
  assert.equal(extrasFor({ title: 'x', content: 'y' }), EMPTY_EXTRA);
});

test('youtubeId matches extractYoutubeId() behaviour', () => {
  assert.equal(youtubeId('https://www.youtube.com/watch?v=3tE78JZ_6Lg'), '3tE78JZ_6Lg');
  assert.equal(youtubeId('https://youtu.be/3tE78JZ_6Lg?t=4'), '3tE78JZ_6Lg');
  assert.equal(youtubeId('https://www.youtube.com/embed/3tE78JZ_6Lg'), '3tE78JZ_6Lg');
  assert.equal(youtubeId('https://www.youtube.com/watch?feature=x&v=3tE78JZ_6Lg'), '3tE78JZ_6Lg');
  assert.equal(youtubeId('https://www.youtube.com/playlist?list=PLabc'), null);
  assert.equal(youtubeId(''), null);
  assert.equal(youtubeId(null), null);
});

const ROUTE_OK = (r) => { const [k, a] = r.split(':'); return k === 'course' ? COURSES.some((c) => c.id === a) : k === 'icourse' ? ICOURSES.some((c) => c.id === a) : k === 'guide' ? ['campo', 'checklists', 'versiculos'].includes(a) : k === 'ex' || k === 'tool'; };

test('lesson extras: 95 entries, 151 quiz questions, valid shapes', () => {
  const entries = Object.entries(LESSON_EXTRAS);
  assert.equal(entries.length, 95);
  let quizCount = 0;
  for (const [id, e] of entries) {
    assert.equal(id.length, 11);
    assert.ok(Array.isArray(e.practice) && Array.isArray(e.quiz) && Array.isArray(e.reflect), id);
    for (const p of e.practice) {
      assert.ok(p.label && p.icon, id);
      assert.match(p.route, /^(ex|tool|guide|course|icourse):[\w-]+$/, id);
      assert.ok(ROUTE_OK(p.route), `${id}: ${p.route}`);
    }
    for (const q of e.quiz) {
      quizCount++;
      assert.ok(q.q && q.why, id);
      assert.ok(q.options.length >= 2, `${id}: ${q.q}`);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, id);
      assert.equal(q.answer, 0);
      assert.equal(new Set(q.options).size, q.options.length, `${id}: duplicated option`);
    }
    for (const r of e.reflect) assert.ok(typeof r === 'string' && r.trim(), id);
    if (e.verse) assert.ok(e.verse.ref && e.verse.text, id);
  }
  assert.equal(quizCount, 151);
});

test('practice courses carry their own extras (quiz with the right answer first)', () => {
  const inline = COURSES.flatMap((c) => c.lessons.filter((l) => l.extras).map((l) => [c, l]));
  assert.equal(inline.length, 41);
  for (const [c, l] of inline) {
    assert.equal(c.kind, 'text', c.id);
    assert.equal(extrasFor(l), l.extras);
    for (const p of l.extras.practice) assert.ok(ROUTE_OK(p.route), `${c.id}: ${p.route}`);
    for (const q of l.extras.quiz) { assert.equal(q.answer, 0); assert.ok(q.why); assert.equal(new Set(q.options).size, q.options.length, q.q); }
    if (l.extras.verse) assert.ok(l.extras.verse.ref && l.extras.verse.text);
  }
});

test('icourses: 4 courses, 15 units, 22 lessons, valid steps', () => {
  assert.equal(ICOURSES.length, 4);
  assert.equal(ICOURSES.reduce((n, c) => n + c.units.length, 0), 15);
  const lessons = ICOURSES.flatMap(icourseLessons);
  assert.equal(lessons.length, 22);
  assert.equal(new Set(lessons.map((l) => l.id)).size, 22, 'lesson ids unique');
  const checkVisual = (v, where) => {
    switch (v.v) {
      case 'staff':
        assert.ok(v.midis.length > 0 && v.midis.every(Number.isInteger), where);
        assert.equal(typeof v.chord, 'boolean'); assert.equal(typeof v.play, 'boolean');
        break;
      case 'keys':
        assert.ok(v.pcs.every((p) => p >= 0 && p < 12), where);
        assert.ok(v.root === null || (v.root >= 0 && v.root < 12), where);
        assert.ok(v.play.every(Number.isInteger), where);
        break;
      case 'rhythm':
        assert.ok(v.events.length > 0 && v.events.every((e) => [1, 2, 3, 4, 6, 8, 16].includes(e.dur) && typeof e.rest === 'boolean'), where);
        assert.ok(v.bpm > 0);
        break;
      case 'tab':
        assert.ok(v.notes.every((n) => n.row >= 0 && n.row < (v.bass ? 4 : 6) && n.fret >= 0), where);
        break;
      case 'pairs':
        assert.ok(v.rows.length > 0 && v.rows.every((r) => r.length === 2), where);
        break;
      default:
        assert.fail(`unknown visual ${v.v} in ${where}`);
    }
  };
  for (const c of ICOURSES) {
    assert.match(c.color, /^#[0-9A-F]{6}$/);
    for (const l of icourseLessons(c)) {
      assert.ok(l.steps.length > 0, l.id);
      for (const s of l.steps) {
        const where = `${l.id}: ${s.title || s.question || s.label}`;
        if (s.t === 'teach') assert.ok(s.title && s.body, where);
        else if (s.t === 'quiz') {
          assert.ok(s.question && s.explain, where);
          assert.ok(s.options.length >= 2, where);
          assert.ok(Number.isInteger(s.answer) && s.answer >= 0 && s.answer < s.options.length, where);
        } else if (s.t === 'practice') {
          assert.ok(s.exercise && s.label && Number.isInteger(s.level), where);
        } else assert.fail(`unknown step ${s.t}`);
        if (s.visual) checkVisual(s.visual, where);
      }
    }
  }
});

test('guides: harmonic field', () => {
  assert.equal(HARMONIC_FIELD.progressions.length, 6);
  assert.deepEqual(chordsInKey(0).map((c) => c.chord), ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
  assert.deepEqual(chordsInKey(7).map((c) => c.chord), ['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim']);
  assert.deepEqual(chordsInKey(0)[0].midis, [48, 52, 55]);
  assert.deepEqual(chordsInKey(0)[6].midis, [59, 62, 65]);
  assert.equal(chordsInKey(0)[4].role, 'Dominante · tensión');
  assert.equal(relativeMinor(0), 'Am');
  for (const p of HARMONIC_FIELD.progressions) assert.ok(p.degrees.every((d) => d >= 0 && d < 7));
});

test('guides: checklists and verses', () => {
  assert.equal(CHECKLISTS.length, 4);
  assert.deepEqual(CHECKLISTS.map((c) => c.items.length), [7, 6, 7, 6]);
  assert.equal(VERSE_GUIDE.length, 16);
  for (const v of VERSE_GUIDE) assert.ok(v.ref && v.text && v.apply);
  assert.equal(verseOfWeek(new Date(2026, 0, 1)), VERSE_GUIDE[0]);
  assert.equal(verseOfWeek(new Date(2026, 0, 8)), VERSE_GUIDE[1]);
});

test('resources: library and channels', () => {
  assert.equal(LIBRARY.length, 42);
  for (const r of LIBRARY) {
    assert.ok(RES_CATEGORIES.includes(r.category), r.title);
    assert.ok(RES_KINDS.includes(r.kind), r.title);
    assert.ok(r.title && r.author && r.desc, r.title);
    assert.match(r.url, /^https:\/\//);
    if (r.kind === 'playlist') assert.ok(playlistId(r.url), r.title);
  }
  const ch = channelsFrom(COURSES);
  assert.equal(ch.length, 14);
  assert.deepEqual(ch.slice(0, 2), [{ name: 'Coalición por el Evangelio', count: 4 }, { name: 'ChordHouse', count: 3 }]);
  assert.equal(channelsFrom(COURSES, 99).length, 75);
  for (let i = 1; i < ch.length; i++) assert.ok(ch[i - 1].count >= ch[i].count);
  assert.ok(ch.every((c) => !/en YouTube/.test(c.name)));
});

test('paths: 9 learning paths whose steps all exist', () => {
  assert.equal(PATHS.length, 9);
  assert.equal(new Set(PATHS.map((p) => p.id)).size, PATHS.length);
  for (const p of PATHS) {
    assert.ok(p.title && p.sub && /^#[0-9a-f]{6}$/i.test(p.color) && p.icon, p.id);
    assert.equal(p.stages.length, 3, p.id);
    const steps = p.stages.flatMap((st) => st.steps);
    assert.equal(new Set(steps).size, steps.length, `${p.id}: repeated step`);
    for (const r of steps) {
      const [k, id] = r.split(':');
      const ok = k === 'course' ? COURSES.some((c) => c.id === id) : k === 'icourse' ? ICOURSES.some((c) => c.id === id) : k === 'ex' ? !!exerciseById(id) : k === 'guide' && ['campo', 'checklists', 'versiculos'].includes(id);
      assert.ok(ok, `${p.id}: ${r}`);
    }
  }
});

test('topics: every course and interactive course has a known topic', () => {
  for (const id of [...COURSES.filter((c) => c.id !== 'v-biblioteca').map((c) => c.id), ...ICOURSES.map((c) => c.id)]) {
    assert.ok(COURSE_TOPICS[id] && COURSE_TOPICS[id].length, id);
    for (const t of COURSE_TOPICS[id]) assert.ok(TOPICS.includes(t), `${id}: ${t}`);
  }
  for (const t of TOPICS) assert.ok(Object.values(COURSE_TOPICS).some((l) => l.includes(t)), t);
});
