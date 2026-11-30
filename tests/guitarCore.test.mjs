import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBars, barIndexAt, beatPos, timeAtPos, chordsInBars, patternFor, fitSlots, nextSlot, setTabCell, cleanBassNotes, fretPositions, bassToTab, BASS_TUNING, normSection } from '../src/js/guitar/guitarCore.js';

const grid = (bpm = 120, n = 40, off = 0.5) => {
  const beatSec = 60 / bpm, beats = Array.from({ length: n }, (_, i) => off + i * beatSec);
  return { beats, downbeats: beats.filter((_, i) => i % 4 === 0), beatsPerBar: 4, beatSec };
};

test('compases: uno por tiempo fuerte, hasta el final de la canción', () => {
  const bars = buildBars(grid(), 30);
  assert.equal(bars[0].s, 0.5);
  assert.equal(bars[0].beats.length, 4);
  assert.ok(bars[bars.length - 1].e >= 30);
  assert.equal(barIndexAt(bars, 0.2), -1);
  assert.equal(barIndexAt(bars, 2.6), 1);
});

test('posición dentro del compás y su inversa', () => {
  const bars = buildBars(grid(), 30);
  assert.equal(beatPos(bars[0], 0.5), 0);
  assert.ok(Math.abs(beatPos(bars[0], 1.25) - 1.5) < 1e-9);
  assert.ok(Math.abs(timeAtPos(bars[0], 1.5) - 1.25) < 1e-9);
});

test('acordes por compás: el que viene sonando y los cambios a la corchea', () => {
  const bars = buildBars(grid(), 30);
  const segs = [{ s: 0, e: 1.5, name: 'Bm' }, { s: 1.52, e: 4.5, name: 'G' }, { s: 4.5, e: 9, name: 'D' }];
  const cb = chordsInBars(bars, segs);
  assert.deepEqual(cb[0].map((c) => [c.name, c.at]), [['Bm', 0], ['G', 2]]);
  assert.deepEqual(cb[1].map((c) => [c.name, c.at, c.carried]), [['G', 0, true]]);
  assert.deepEqual(cb[2].map((c) => c.name), ['D']);
});

test('rasgueo: patrón de la sección, si no el de la canción, si no según el compás', () => {
  const g = { pattern: 'worship', sections: { coro: ['D', '', 'D', '', 'D', 'U', 'D', 'U'] } };
  assert.deepEqual(patternFor(g, 'Coro 2', 4), ['D', '', 'D', '', 'D', 'U', 'D', 'U']);
  assert.deepEqual(patternFor(g, 'Verso 1', 4), ['D', 'U', 'D', 'U', 'D', 'U', 'D', 'U']);
  assert.equal(patternFor(null, '', 3).length, 6);
  assert.equal(fitSlots(['D', 'U'], 5).join(','), 'D,U,D,U,D');
  assert.equal(nextSlot('D'), 'U'); assert.equal(nextSlot(''), 'D');
  assert.equal(normSection('Verso 2'), 'verso');
});

test('tablatura: poner, cambiar y quitar un traste', () => {
  let ev = setTabCell([], 0, 4, 2, 7);
  ev = setTabCell(ev, 0, 0, 3, 5);
  ev = setTabCell(ev, 0, 4, 2, 9);
  assert.deepEqual(ev, [{ bar: 0, p: 0, s: 3, f: 5 }, { bar: 0, p: 4, s: 2, f: 9 }]);
  ev = setTabCell(ev, 0, 4, 2, null);
  assert.equal(ev.length, 1);
});

test('bajo: notas fuera de registro se corrigen de octava y se unen las pegadas iguales', () => {
  const n = cleanBassNotes([{ s: 0, e: 0.5, m: 71 }, { s: 0.52, e: 1, m: 47 }, { s: 1, e: 1.2, m: 20 }]);
  assert.deepEqual(n.map((x) => x.m), [47, 32]);
  assert.equal(n[0].e, 1);
});

test('bajo: cuerdas y trastes con poco movimiento de mano', () => {
  // E A B E (bajo) → cuerdas al aire o trastes bajos, todo en la afinación EADG.
  const pos = fretPositions([28, 33, 35, 40], BASS_TUNING);
  pos.forEach((p, i) => assert.equal(BASS_TUNING[p.s] + p.f, [28, 33, 35, 40][i]));
  assert.ok(pos.every((p) => p.f <= 7), JSON.stringify(pos));
  assert.equal(pos[0].f, 0);   // Mi al aire
});

test('bajo: notas → tab por compás a la semicorchea', () => {
  const bars = buildBars(grid(), 30);
  const notes = [{ s: 0.5, e: 0.95, m: 35 }, { s: 1.0, e: 1.45, m: 35 }, { s: 1.5, e: 2.4, m: 31 }, { s: 2.5, e: 3.4, m: 38 }];
  const tab = bassToTab(notes, bars);
  assert.deepEqual(tab.map((x) => [x.bar, x.p]), [[0, 0], [0, 4], [0, 8], [1, 0]]);
  tab.forEach((x, i) => assert.equal(BASS_TUNING[x.s] + x.f, notes[i].m));
});
