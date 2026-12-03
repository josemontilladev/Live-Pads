import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DRUM_ROUTES, routeNote, splitToGm, gmDrumPad, drumKeyLabel } from '../src/js/midi/drumSplitCore.js';
import { normalizeFx, delaySeconds, fxTail, filterHz, REVERB_TYPES, DELAY_DIVS, DEFAULT_FX } from '../src/js/stems/pianoFx.js';
import { SOUND_PRESETS, INSTRUMENTS, MAX_LAYERS, DEFAULT_SOUND_ID, normalizeLayers, normalizeSound, sameSound, loadRig, soundOptionsHtml, layerOpts, layerTraits } from '../src/js/stems/pianoRig.js';
import { KIT_BANKS } from '../src/js/data/banks.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('drums: el canal 10 siempre va a la batería salvo con «Todo al piano»', () => {
  assert.equal(routeNote({ route: 'pads', channel: 9, note: 60 }), 'drum');
  assert.equal(routeNote({ route: 'split-c3', channel: 9, note: 80 }), 'drum');
  assert.equal(routeNote({ route: 'off', channel: 9, note: 36 }), 'piano');
  assert.equal(routeNote({ route: 'pads', channel: 0, note: 36 }), 'piano');
});

test('drums: una nota aprendida como drum pad respeta su canal', () => {
  const m = { action: 'drum', id: '0', ch: 9 };
  assert.equal(routeNote({ route: 'pads', channel: 9, note: 36, mapping: m }), 'drum');
  assert.equal(routeNote({ route: 'pads', channel: 0, note: 36, mapping: m }), 'piano');
  // Mapeos antiguos sin canal: cualquier canal.
  assert.equal(routeNote({ route: 'pads', channel: 0, note: 36, mapping: { action: 'drum', id: '0' } }), 'drum');
  // Otras funciones asignadas a teclas no le quitan notas al piano.
  assert.equal(routeNote({ route: 'pads', channel: 0, note: 60, mapping: { action: 'pad', id: 'C' } }), 'piano');
});

test('drums: mano izquierda por debajo del split', () => {
  assert.equal(routeNote({ route: 'split-c3', channel: 0, note: 47 }), 'drum');
  assert.equal(routeNote({ route: 'split-c3', channel: 0, note: 48 }), 'piano');
  assert.equal(routeNote({ route: 'split-c2', channel: 0, note: 35 }), 'drum');
  assert.equal(routeNote({ route: 'split-c2', channel: 0, note: 36 }), 'piano');
  // C3 split: la octava C2–B2 es el kit GM tal cual; la de abajo, platos.
  assert.equal(splitToGm(36, 48), 36);
  assert.equal(splitToGm(38, 48), 38);
  assert.equal(splitToGm(42, 48), 42);
  assert.equal(splitToGm(25, 48), 49);
  assert.equal(splitToGm(27, 48), 51);
  assert.equal(splitToGm(23, 48), null);
  assert.equal(splitToGm(24, 36), 36);
});

test('drums: las notas GM básicas encuentran pad en todos los kits', () => {
  assert.ok(DRUM_ROUTES.length === 4);
  for (const kit of KIT_BANKS) {
    for (const gm of [36, 38]) assert.ok(gmDrumPad(kit, gm), `${kit.id}: GM ${gm}`);
    // Hi-hat: todos los kits menos Retro Juno (solo bombo, cajas y toms).
    if (kit.id !== 'retro_juno') assert.ok(gmDrumPad(kit, 42), `${kit.id}: GM 42`);
    assert.ok(drumKeyLabel(kit, 36), kit.id);
  }
  const byId = (id) => KIT_BANKS.find(k => k.id === id);
  assert.equal(gmDrumPad(byId('worship_acoustic'), 36).type, 'kick');
  assert.equal(gmDrumPad(byId('gospel_live'), 42).type, 'shaker');
  assert.equal(gmDrumPad(byId('latin'), 36).type, 'congaL');
  assert.equal(gmDrumPad(byId('retro_juno'), 42), null);
  assert.equal(gmDrumPad(KIT_BANKS[0], 999), null);
});

test('fx: normaliza, limita y calcula el delay a tempo', () => {
  const fx = normalizeFx({ reverbType: 'nada', reverbMix: 5, delayFeedback: 2, delayDiv: 'x', brightness: -40 });
  assert.equal(fx.reverbType, DEFAULT_FX.reverbType);
  assert.equal(fx.reverbMix, 1);
  assert.equal(fx.delayFeedback, 0.85);
  assert.equal(fx.delayDiv, 'off');
  assert.equal(fx.brightness, -12);
  assert.equal(delaySeconds('off', 120), null);
  assert.equal(delaySeconds('1/4', 120), 0.5);
  assert.equal(delaySeconds('1/8d', 120), 0.375);
  assert.equal(delaySeconds('1/8', 60), 0.5);
  assert.ok(delaySeconds('1/4d', 30) <= 2.5);
  for (const r of REVERB_TYPES) assert.ok(fxTail(normalizeFx({ reverbType: r.id }), 120) >= r.sec);
  assert.ok(fxTail(normalizeFx({ reverbType: 'cathedral', delayDiv: '1/4', delayFeedback: 0.85 }), 60) <= 14);
});

test('packs: cada bank.json apunta a archivos que existen, con bucles y capas válidos', () => {
  const dir = path.join(ROOT, 'src/assets/Instruments');
  const folders = fs.readdirSync(dir);
  assert.deepEqual(folders.sort(), ['Choir', 'ChurchOrgan', 'DrawbarOrgan', 'FMPiano', 'Grand', 'NylonGuitar', 'StringEnsemble', 'WarmPad']);
  for (const f of folders) {
    const man = JSON.parse(fs.readFileSync(path.join(dir, f, 'bank.json'), 'utf8'));
    assert.ok(man.samples.length >= 10, f);
    assert.ok(fs.existsSync(path.join(dir, f, 'CREDITS.txt')), f);
    for (const s of man.samples) {
      assert.ok(fs.statSync(path.join(dir, f, s.file)).size > 1000, `${f}/${s.file}`);
      assert.ok(s.midi >= 21 && s.midi <= 108, `${f}/${s.file}`);
      if (s.loopStart != null) assert.ok(s.loopEnd - s.loopStart >= 0.5, `${f}/${s.file}: bucle corto`);
    }
  }
  const grand = JSON.parse(fs.readFileSync(path.join(dir, 'Grand/bank.json'), 'utf8'));
  assert.equal(grand.layers.length, 4);
  for (let li = 0; li < 4; li++) assert.equal(grand.samples.filter(s => s.layer === li).length, 30, `capa ${li}`);
});

test('fx: ecualizador, filtro, compresor y release dentro de rango', () => {
  const fx = normalizeFx({ low: 40, mid: -40, filter: 3, comp: -1, release: 9 });
  assert.deepEqual([fx.low, fx.mid, fx.filter, fx.comp, fx.release], [12, -12, 1, 0, 3]);
  const d = normalizeFx();
  assert.deepEqual([d.low, d.mid, d.filter, d.comp, d.release], [0, 0, 1, 0, 1]);
  assert.equal(Math.round(filterHz(0)), 300);
  assert.equal(Math.round(filterHz(1)), 20000);
});

test('sonidos: preajustes válidos, capas limitadas y «modificado»', () => {
  const ids = new Set(INSTRUMENTS.map(i => i.id));
  const seen = new Set();
  assert.ok(SOUND_PRESETS.some(p => p.id === DEFAULT_SOUND_ID));
  for (const p of SOUND_PRESETS) {
    assert.ok(!seen.has(p.id), p.id); seen.add(p.id);
    assert.ok(p.layers.length >= 1 && p.layers.length <= MAX_LAYERS, p.id);
    for (const l of p.layers) assert.ok(ids.has(l.inst), `${p.id}: ${l.inst}`);
    const n = normalizeFx(p.fx);
    for (const [k, v] of Object.entries(p.fx)) assert.equal(n[k], v, `${p.id}.${k}`);
    assert.ok(sameSound(p.layers, { ...DEFAULT_FX, ...p.fx }, p, normalizeFx), p.id);
  }
  const p = SOUND_PRESETS[0];
  assert.ok(!sameSound(p.layers, { ...DEFAULT_FX, ...p.fx, reverbMix: 0.9 }, p, normalizeFx));
  assert.ok(!sameSound([{ ...p.layers[0], vol: 0.2 }, ...p.layers.slice(1)], { ...DEFAULT_FX, ...p.fx }, p, normalizeFx));
  // Capas: ignora instrumentos desconocidos, limita a 4 y nunca queda vacío.
  const many = Array.from({ length: 7 }, () => ({ inst: 'piano', vol: 3 }));
  assert.equal(normalizeLayers(many).length, MAX_LAYERS);
  assert.equal(normalizeLayers(many)[0].vol, 1);
  assert.deepEqual(normalizeLayers([{ inst: 'nada' }]), [{ inst: 'piano', vol: 1, on: true }]);
  // Sonidos propios.
  assert.equal(normalizeSound({ name: '  ' }), null);
  const own = normalizeSound({ name: 'Domingo', layers: [{ inst: 'rhodes', vol: 0.5 }], fx: { reverbMix: 0.4 } });
  assert.match(own.id, /^u-/); assert.equal(own.group, 'Mis sonidos'); assert.equal(own.layers[0].inst, 'rhodes');
  assert.match(soundOptionsHtml([own]), /<optgroup label="Mis sonidos"><option value="u-/);
});

test('sonidos: cada preajuste tiene su carácter (descripción, capas con entrada, octava o zona)', () => {
  const descs = new Set();
  for (const p of SOUND_PRESETS) {
    assert.ok(p.desc && p.desc.length > 20, p.id);
    assert.ok(!descs.has(p.desc), p.id); descs.add(p.desc);
    assert.ok(Object.keys(p.fx).length >= 3, `${p.id}: efectos propios`);
  }
  // Sin dos preajustes iguales en capas y efectos.
  const sig = SOUND_PRESETS.map(p => JSON.stringify([normalizeLayers(p.layers), normalizeFx(p.fx)]));
  assert.equal(new Set(sig).size, sig.length);
  // Carácter de la capa: se conserva al normalizar, se limita y cuenta para «modificado».
  const [l] = normalizeLayers([{ inst: 'strings', vol: 0.5, oct: -3, atk: 9, vel: 0.3, hi: 200, pan: 0 }]);
  assert.deepEqual(l, { inst: 'strings', vol: 0.5, on: true, oct: -2, atk: 3, vel: 0.3 });
  assert.deepEqual(layerOpts({ inst: 'piano' }), { oct: 0, atk: 0, rel: 1, vel: 1, lo: 0, hi: 127, pan: 0 });
  assert.equal(layerTraits({ oct: -1, atk: 0.5 }), '8va ↓ · entra lenta');
  assert.equal(layerTraits({ hi: 47 }), 'hasta B2');
  const g = SOUND_PRESETS.find(p => p.id === 'grand-strings');
  const fx = { ...DEFAULT_FX, ...g.fx };
  assert.ok(sameSound(g.layers, fx, g, normalizeFx));
  assert.ok(!sameSound(g.layers.map((x, i) => (i === 2 ? { ...x, oct: 0 } : x)), fx, g, normalizeFx));
  // Un sonido propio guarda el carácter de sus capas.
  const own = normalizeSound({ name: 'X', layers: g.layers, fx: g.fx });
  assert.equal(own.layers[2].oct, -1);
});

test('sonidos: sin nada guardado, el piano por defecto o el instrumento de antes', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  try {
    assert.equal(loadRig().soundId, DEFAULT_SOUND_ID);
    store.set('livepads.piano.instrument', 'b3');
    const r = loadRig();
    assert.equal(r.soundId, 'b3-gospel'); assert.deepEqual(r.layers, [{ inst: 'b3', vol: 1, on: true }]);
    store.set('livepads.piano.instrument', 'bass');
    assert.equal(loadRig().soundId, null);
    store.set('livepads.piano.rig', JSON.stringify({ soundId: 'rhodes-pad', layers: [{ inst: 'rhodes', vol: 0.7 }] }));
    assert.equal(loadRig().soundId, 'rhodes-pad');
  } finally { delete globalThis.localStorage; }
});
