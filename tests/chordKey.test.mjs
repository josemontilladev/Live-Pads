import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseChord, chordsOfLyrics, keyOfLyrics, keyShift } from '../src/js/utils/chordKey.js';

test('parseChord: raíz, menor y disminuido', () => {
  assert.deepEqual(parseChord('F#m7'), { pc: 6, minor: true, dim: false });
  assert.deepEqual(parseChord('Bbmaj7'), { pc: 10, minor: false, dim: false });
  assert.equal(parseChord('D/F#').pc, 2);
  assert.equal(parseChord('Bdim').dim, true);
  assert.equal(parseChord('Coro'), null);
});

test('acordes entre corchetes y en líneas solo de acordes; ignora [Coro]', () => {
  const t = '[Coro]\nG            D\n  Agradecido estoy\n[Em]Por todo lo que [C]has hecho\nIntro: | G | D |';
  assert.deepEqual(chordsOfLyrics(t).map((c) => c.pc), [7, 2, 4, 0]);
});

test('tono de cifras típicas', () => {
  assert.equal(keyOfLyrics('[G]Agradecido [D]estoy [Em]por todo [C]lo que has hecho\n[G]Señor [D]Jesús [C]te [G]amo').name, 'G');
  assert.equal(keyOfLyrics('[Am]Oh [F]Dios [C]eres [G]bueno [Am]siempre [E]fiel [Am]amén').name, 'Am');
  assert.equal(keyOfLyrics('[Bb]Santo [F]santo [Gm]santo [Eb]es el [Bb]Señor').name, 'Bb');
  assert.equal(keyOfLyrics('Solo letra sin acordes'), null);
});

test('keyShift: semitonos entre tonos (relativos = mismo tono)', () => {
  assert.equal(keyShift('G', 'A'), 2);
  assert.equal(keyShift('A', 'G'), -2);
  assert.equal(keyShift('C', 'Am'), 0);
  assert.equal(keyShift('E', 'Bb'), 6);
  assert.equal(keyShift('D', 'C#m'), 2);
});
