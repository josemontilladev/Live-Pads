import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseKey, diatonic, buildChord, voice, arpOrder, useFlats, keyName, VARIATIONS } from '../src/js/live/chordPadCore.js';

test('acordes: el tono se lee de la tarjeta (inglés, español, bemoles, menor)', () => {
  assert.deepEqual(parseKey('C'), { pc: 0, minor: false });
  assert.deepEqual(parseKey('F#m'), { pc: 6, minor: true });
  assert.deepEqual(parseKey('Bb'), { pc: 10, minor: false });
  assert.deepEqual(parseKey('Sol'), { pc: 7, minor: false });
  assert.deepEqual(parseKey('Re menor'), { pc: 2, minor: true });
  assert.deepEqual(parseKey('Ebmaj7'), { pc: 3, minor: false });   // «maj» no es menor
  assert.equal(parseKey('xyz'), null);
  assert.equal(keyName(parseKey('Bb')), 'Bb');
  assert.ok(useFlats(parseKey('F')) && !useFlats(parseKey('G')) && useFlats(parseKey('Dm')));
});

test('acordes: los 7 del tono con su grado (mayor y menor)', () => {
  const d = diatonic(parseKey('G'));
  assert.deepEqual(d.map((c) => c.degree), ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']);
  assert.deepEqual(d.map((c) => buildChord(c).name), ['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim']);
  const m = diatonic(parseKey('Am')).map((c) => buildChord(c).name);
  assert.deepEqual(m, ['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G']);
  const f = diatonic(parseKey('F')).map((c) => buildChord(c, '', { flats: true }).name);
  assert.equal(f[3], 'Bb');
});

test('acordes: variaciones con su nombre de cifrado', () => {
  const [I, ii, , , V] = diatonic(parseKey('C'));
  assert.equal(VARIATIONS.length, 8);
  assert.equal(buildChord(I, 'sus4').name, 'Csus4');
  assert.equal(buildChord(I, 'add9').name, 'Cadd9');
  assert.equal(buildChord(ii, 'add9').name, 'Dm(add9)');
  assert.equal(buildChord(V, '7').name, 'G7');
  assert.equal(buildChord(ii, '7').name, 'Dm7');
  assert.equal(buildChord(I, 'maj7').name, 'Cmaj7');
  assert.equal(buildChord(I, 'swap').name, 'Cm');
  assert.equal(buildChord(ii, 'swap').name, 'D');
  const inv = buildChord(I, 'inv');
  assert.equal(inv.name, 'C/E'); assert.equal(inv.bassPc, 4);
  assert.deepEqual(buildChord(I, 'sus2').intervals, [0, 2, 7]);
});

test('acordes: voicing cerrado, bajo aparte y voces que se mueven poco', () => {
  const k = diatonic(parseKey('C'));
  const C = voice(buildChord(k[0]));
  assert.equal(C.upper.length, 3);
  assert.deepEqual(C.upper.map((n) => n % 12).sort((a, b) => a - b), [0, 4, 7]);
  assert.ok(C.bass < C.upper[0] && C.bass % 12 === 0 && C.bass >= 40 && C.bass <= 52, String(C.bass));
  // C → F → G: conducción de voces (cada voz se mueve como mucho 4 semitonos, sin saltos de octava).
  const F = voice(buildChord(k[3]), C.upper), G = voice(buildChord(k[4]), F.upper);
  for (const [a, b] of [[C.upper, F.upper], [F.upper, G.upper]]) {
    const moved = a.reduce((s, n, i) => s + Math.abs(n - b[i]), 0);
    assert.ok(moved <= 6, `${a} → ${b}`);
  }
  // Sin bajo y una octava arriba.
  const hi = voice(buildChord(k[0]), null, { bass: false, octave: 1 });
  assert.equal(hi.bass, null); assert.ok(hi.upper[0] >= 60);
  // C/E: el bajo es la tercera.
  assert.equal(voice(buildChord(k[0], 'inv')).bass % 12, 4);
  // Arpegio: sube y baja con la octava arriba.
  assert.deepEqual(arpOrder([60, 64, 67]), [60, 64, 67, 72, 67, 64]);
});
