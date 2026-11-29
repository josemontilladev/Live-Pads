import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeLabels } from '../src/js/ui/chordLabelsCore.js';

const it = (x, tw, s, e) => ({ x, tw, s: { s, e }, label: false });

test('acordes juntos: el que no cabe con aire se escribe compacto en vez de esconderse', () => {
  // D larga, A corta pegada a E larga (como en «Verso 2»): antes la A quedaba como raya.
  const items = [it(0, 20, 0, 4), it(80, 20, 4, 4.6), it(103, 20, 4.6, 9)];
  placeLabels(items);
  assert.deepEqual(items.map((x) => !!x.label), [true, true, true]);
  assert.equal(!!items[1].compact, true);
  assert.equal(!!items[0].compact, false);
});

test('si ni compacto cabe, sigue siendo una raya (sin montarse)', () => {
  const items = [it(0, 20, 0, 4), it(4, 20, 4, 4.3), it(12, 20, 4.3, 9)];
  placeLabels(items);
  assert.equal(items[1].label, false);
});
